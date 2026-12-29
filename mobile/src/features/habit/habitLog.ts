import type { Database, Sql } from '../../lib/db/database';
import { uuidv5 } from '../../lib/uuid';

// Ticks for the daily habit: one row per user and day, with an id every phone derives the same way.
// The day keeps the list it was measured against, so changing the habit later never rewrites a day
// that was already finished.

const HABIT_LOG_NAMESPACE = '5e0f3b1c-7a24-4d9e-8c61-2f9b7d4a1e38';
export type HabitDay = { date: string; targetIds: string[]; doneIds: string[] };

export const habitLogId = (userId: string, date: string) =>
  uuidv5(`${userId}/${date}`, HABIT_LOG_NAMESPACE);

export const habitFinished = (day: Pick<HabitDay, 'targetIds' | 'doneIds'>) =>
  day.targetIds.length > 0 && day.targetIds.every((id) => day.doneIds.includes(id));

type Row = { date: string; target_ids: string; done_ids: string };
const toDay = (row: Row): HabitDay => ({
  date: row.date,
  targetIds: JSON.parse(row.target_ids) as string[],
  doneIds: JSON.parse(row.done_ids) as string[],
});

export async function readHabitDay(
  db: Sql,
  userId: string,
  date: string,
): Promise<HabitDay | null> {
  const row = await db.first<Row>(
    'SELECT date, target_ids, done_ids FROM habit_logs WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
    [habitLogId(userId, date), userId],
  );
  return row ? toDay(row) : null;
}

export async function listHabitDays(db: Sql, userId: string, since: string): Promise<HabitDay[]> {
  const rows = await db.all<Row>(
    `SELECT date, target_ids, done_ids FROM habit_logs
     WHERE user_id = ? AND date >= ? AND deleted_at IS NULL ORDER BY date DESC`,
    [userId, since],
  );
  return rows.map(toDay);
}

// Ticks or unticks one exercise. Two quick taps on different exercises both survive, because each
// reads and writes the day inside its own transaction.
export async function setHabitDone(
  db: Database,
  userId: string,
  date: string,
  habit: string[],
  exerciseId: string,
  done: boolean,
  now: Date,
): Promise<void> {
  const targetIds = [...new Set(habit)];
  if (!targetIds.includes(exerciseId)) throw new Error('This exercise is not in your daily habit.');
  await db.transaction(async (tx) => {
    const before = (await readHabitDay(tx, userId, date))?.doneIds ?? [];
    const doneIds = targetIds.filter((id) => (id === exerciseId ? done : before.includes(id)));
    await tx.run(
      `INSERT INTO habit_logs (id, user_id, date, target_ids, done_ids, updated_at, deleted_at, dirty)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 1)
       ON CONFLICT(id) DO UPDATE SET target_ids = excluded.target_ids, done_ids = excluded.done_ids,
         updated_at = excluded.updated_at, deleted_at = NULL, dirty = 1
       WHERE habit_logs.user_id = excluded.user_id`,
      [
        habitLogId(userId, date),
        userId,
        date,
        JSON.stringify(targetIds),
        JSON.stringify(doneIds),
        now.toISOString(),
      ],
    );
  });
}
