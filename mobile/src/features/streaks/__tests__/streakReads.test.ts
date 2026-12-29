import { expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import { setHabitDone } from '../../habit/habitLog';
import { listDays, listPlans, saveDay, saveHabit, savePlan } from '../../plans/plans';
import { snapshot } from '../../workouts/__tests__/fixtures';
import { completeRestDay } from '../../workouts/restDays';
import { finishSession, startSession } from '../../workouts/workouts';
import { readStreaks } from '../streakReads';

const user = '00000000-0000-4000-8000-000000000001';
const on = (day: number, hour = 9) => new Date(Date.UTC(2026, 9, day, hour));
const date = (day: number) => `2026-10-${String(day).padStart(2, '0')}`;

it('reads streaks from completed sessions, recorded rest and habit ticks', async () => {
  const db = await testDatabase();
  const planId = await savePlan(
    db,
    user,
    { name: 'Cycle', shape: 'cycle', difficulty: 'standard', active: true },
    on(1),
  );
  const base = { planId, weekday: null };
  await saveDay(db, user, { ...base, position: 0, name: 'Push', restDay: false }, on(1));
  await saveDay(db, user, { ...base, position: 1, name: 'Off', restDay: true }, on(1));
  const plan = (await listPlans(db, user))[0]!;
  const [push, off] = await listDays(db, user, planId);
  const train = async (day: number, status: 'completed' | 'abandoned' = 'completed') => {
    const input = { planId, dayId: push!.id, localDate: date(day), snapshot: snapshot() };
    const id = await startSession(db, user, input, on(day));
    await finishSession(db, user, id, status, on(day, 10));
  };
  await train(2);
  await train(5);
  const rest = { plan, day: off!, localDate: date(8), previousCompletionId: null };
  await completeRestDay(db, user, rest, on(8));
  await train(9, 'abandoned');
  await saveHabit(db, user, ['Plank'], on(1));
  await setHabitDone(db, user, date(8), ['Plank'], 'Plank', true, on(8));

  const streaks = await readStreaks(db, user, date(9), 3);
  expect(streaks.training).toEqual({ count: 2, lastSafeDay: date(12) });
  expect(streaks.habit).toEqual({ count: 1, lastSafeDay: date(9) });
  expect(streaks).toMatchObject({ habitIds: ['Plank'], habitToday: null, trainedToday: false });
  expect(streaks.schedule?.shape).toBe('cycle');
});
