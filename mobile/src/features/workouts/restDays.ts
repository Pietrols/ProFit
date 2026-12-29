import type { Database } from '../../lib/db/database';
import { timeSqlV1 } from '../../lib/db/timeSql';
import { uuidv5 } from '../../lib/uuid';
import type { Plan, PlanDay } from '../plans/types';
import { validateSession } from './model';
import { getSession } from './sessionReads';
import type { SessionInput, WorkoutSession } from './types';

// A rest day recorded from Home: one completed session with no sets, timer or training screen.

// Fixed for good: changing it would let another phone record the same rest day twice.
const REST_DAY_NAMESPACE = 'b2f0c5a4-6d7e-4f18-9c3a-1e5d8b7a4c60';

// The same tap, retried or repeated on another phone, must name the same occurrence.
// A weekly rest day happens once per date. A cycle rest day happens once per lap, so it is named by
// the completion that came before it.
export function restDayId(
  userId: string,
  plan: Pick<Plan, 'id' | 'shape'>,
  dayId: string,
  localDate: string,
  previousCompletionId: string | null,
): string {
  const occurrence = plan.shape === 'weekly' ? localDate : (previousCompletionId ?? 'first-lap');
  return uuidv5([userId, plan.id, dayId, occurrence].join('/'), REST_DAY_NAMESPACE);
}

// Home shows the acknowledgement instead of the next day's button until the date changes, so a
// double tap can never skip two days of a cycle.
export function restDoneToday(
  latest: Pick<WorkoutSession, 'localDate' | 'snapshot' | 'status'> | null,
  today: string,
): boolean {
  return (
    latest !== null &&
    latest.status === 'completed' &&
    latest.snapshot.restDay &&
    latest.localDate === today
  );
}

export async function completeRestDay(
  db: Database,
  userId: string,
  input: { plan: Plan; day: PlanDay; localDate: string; previousCompletionId: string | null },
  now: Date,
): Promise<string> {
  const { plan, day, localDate, previousCompletionId } = input;
  if (!day.restDay || day.planId !== plan.id) throw new Error('Choose a rest day from this plan.');
  const id = restDayId(userId, plan, day.id, localDate, previousCompletionId);
  const at = now.toISOString();
  const session: SessionInput = {
    planId: plan.id,
    dayId: day.id,
    localDate,
    startedAt: at,
    endedAt: at,
    status: 'completed',
    notes: '',
    easierToday: false,
    snapshot: {
      planName: plan.name,
      dayName: day.name,
      difficulty: plan.difficulty,
      restDay: true,
      exercises: [],
    },
  };
  const error = validateSession(session);
  if (error) throw new Error(error);
  await db.transaction(async (tx) => {
    const active = await tx.first(
      "SELECT id FROM workout_sessions WHERE user_id = ? AND status = 'active' AND deleted_at IS NULL",
      [userId],
    );
    if (active) throw new Error('Resume or finish your active session first.');
    // A live row is left alone, so a repeated tap keeps the first time. An undone one comes back.
    await tx.run(
      `INSERT INTO workout_sessions (id, user_id, plan_id, day_id, local_date, started_at, ended_at, status, notes, easier_today, snapshot, updated_at, deleted_at, dirty)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', '', 0, ?, ?, NULL, 1)
      ON CONFLICT(id) DO UPDATE SET started_at = excluded.started_at, ended_at = excluded.ended_at,
        local_date = excluded.local_date, snapshot = excluded.snapshot,
        updated_at = excluded.updated_at, deleted_at = NULL, dirty = 1
      WHERE workout_sessions.user_id = excluded.user_id AND workout_sessions.deleted_at IS NOT NULL`,
      [id, userId, plan.id, day.id, localDate, at, at, JSON.stringify(session.snapshot), at],
    );
  });
  return id;
}

export async function undoRestDay(db: Database, userId: string, id: string, now: Date) {
  await db.transaction(async (tx) => {
    const session = await getSession(tx, userId, id);
    if (!session) return; // Already undone, here or on another phone.
    if (!session.snapshot.restDay) throw new Error('Only a rest day can be undone here.');
    const successor = await tx.first(
      `SELECT id FROM workout_sessions WHERE user_id = ? AND plan_id = ? AND id <> ? AND deleted_at IS NULL
        AND ${timeSqlV1('started_at')} >= ? LIMIT 1`,
      [userId, session.planId, id, Date.parse(session.startedAt)],
    );
    if (successor)
      throw new Error('You have already started the next day, so this rest day stays recorded.');
    const at = now.toISOString();
    await tx.run(
      'UPDATE workout_sessions SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
      [at, at, id, userId],
    );
  });
}
