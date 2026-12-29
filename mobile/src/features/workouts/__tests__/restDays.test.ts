import { describe, expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import { todaysDay } from '../../plans/logic';
import { listDays, listPlans, saveDay, savePlan } from '../../plans/plans';
import type { Shape } from '../../plans/types';
import { lastCompletion } from '../logic';
import { completeRestDay, restDayId, restDoneToday, undoRestDay } from '../restDays';
import { finishSession, listSessions, startSession } from '../workouts';
import { readWorkoutOverview } from '../workoutReads';
import { at, other, snapshot, user } from './fixtures';

const today = '2026-10-09';

async function fixture(shape: Shape = 'cycle') {
  const db = await testDatabase();
  const planId = await savePlan(
    db,
    user,
    { name: 'My cycle', shape, difficulty: 'standard', active: true },
    at(0),
  );
  const weekday = (day: number) => (shape === 'weekly' ? day : null);
  const day = { planId, restDay: false };
  await saveDay(
    db,
    user,
    { ...day, position: 0, weekday: weekday(5), name: 'Off', restDay: true },
    at(0),
  );
  await saveDay(db, user, { ...day, position: 1, weekday: weekday(6), name: 'Push' }, at(0));
  const plan = (await listPlans(db, user))[0]!;
  const days = await listDays(db, user, planId);
  return { db, plan, rest: days[0]!, push: days[1]!, days };
}

describe('rest day completion', () => {
  it('records one completed session with no sets and moves the cycle on', async () => {
    const { db, plan, rest, push, days } = await fixture();
    const input = { plan, day: rest, localDate: today, previousCompletionId: null };
    const id = await completeRestDay(db, user, input, at(1));
    expect(await completeRestDay(db, user, input, at(2))).toBe(id);
    const sessions = await listSessions(db, user);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      status: 'completed',
      startedAt: at(1).toISOString(),
      endedAt: at(1).toISOString(),
      snapshot: { restDay: true, exercises: [] },
    });
    const { latestCompletion } = await readWorkoutOverview(db, user, plan.id);
    expect(restDoneToday(latestCompletion, today)).toBe(true);
    expect(restDoneToday(latestCompletion, '2026-10-10')).toBe(false);
    expect(todaysDay(plan, days, lastCompletion(plan.id, sessions), today)?.id).toBe(push.id);
  });

  it('gives a second lap of the cycle its own occurrence', () => {
    const plan = { id: other, shape: 'cycle' as const };
    const first = restDayId(user, plan, 'day', today, null);
    expect(restDayId(user, plan, 'day', '2026-10-10', null)).toBe(first);
    expect(restDayId(user, plan, 'day', today, 'push-1')).not.toBe(first);
  });

  it('names a weekly rest day by its date, whatever came before it', () => {
    const plan = { id: other, shape: 'weekly' as const };
    const first = restDayId(user, plan, 'day', today, null);
    expect(restDayId(user, plan, 'day', today, 'push-1')).toBe(first);
    expect(restDayId(user, plan, 'day', '2026-10-16', null)).not.toBe(first);
  });

  it('undoes only that day and can record it again under the same id', async () => {
    const { db, plan, rest } = await fixture('weekly');
    const input = { plan, day: rest, localDate: today, previousCompletionId: null };
    const id = await completeRestDay(db, user, input, at(1));
    await undoRestDay(db, user, id, at(2));
    await undoRestDay(db, user, id, at(3));
    expect(await listSessions(db, user)).toEqual([]);
    expect(await completeRestDay(db, user, input, at(4))).toBe(id);
    expect(await listSessions(db, user)).toHaveLength(1);
  });

  it('keeps the rest day once the next workout has started', async () => {
    const { db, plan, rest, push } = await fixture();
    const input = { plan, day: rest, localDate: today, previousCompletionId: null };
    const id = await completeRestDay(db, user, input, at(1));
    const next = { planId: plan.id, dayId: push.id, localDate: today, snapshot: snapshot() };
    const session = await startSession(db, user, next, at(2));
    await expect(undoRestDay(db, user, id, at(3))).rejects.toThrow('already started the next day');
    await finishSession(db, user, session, 'abandoned', at(4));
    expect(await listSessions(db, user)).toHaveLength(2);
  });

  it('refuses a training day, an active session and a workout passed to undo', async () => {
    const { db, plan, rest, push } = await fixture();
    const input = { plan, day: push, localDate: today, previousCompletionId: null };
    await expect(completeRestDay(db, user, input, at(1))).rejects.toThrow('Choose a rest day');
    const next = { planId: plan.id, dayId: push.id, localDate: today, snapshot: snapshot() };
    const session = await startSession(db, user, next, at(2));
    await expect(completeRestDay(db, user, { ...input, day: rest }, at(3))).rejects.toThrow(
      'active session',
    );
    await expect(undoRestDay(db, user, session, at(3))).rejects.toThrow('Only a rest day');
  });
});
