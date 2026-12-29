import { expect, it } from 'vitest';
import type { Database } from '../../../lib/db/database';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import { saveDay, savePlan } from '../../plans/plans';
import type { LogField } from '../../plans/types';
import { saveWeight } from '../../weight/weightLog';
import { snapshot } from '../../workouts/__tests__/fixtures';
import type { SetValues } from '../../workouts/types';
import { deleteSession, finishSession, saveSet, startSession } from '../../workouts/workouts';
import { countWorkouts, readBests, readProgress, readStrength } from '../progressReads';

const user = '00000000-0000-4000-8000-000000000001';
const on = (day: number, minute = 0) => new Date(Date.UTC(2026, 9, day, 9, minute));
const date = (day: number) => `2026-10-${String(day).padStart(2, '0')}`;
const BENCH = 'Barbell_Bench_Press';

async function fixture() {
  const db = await testDatabase();
  const plan = { name: 'P', shape: 'cycle', difficulty: 'standard', active: true } as const;
  const planId = await savePlan(db, user, plan, on(1));
  const day = { planId, position: 0, weekday: null, name: 'Push', restDay: false };
  const dayId = await saveDay(db, user, day, on(1));
  return { db, train: trainer(db, planId, dayId) };
}
const trainer =
  (db: Database, planId: string, dayId: string) =>
  async (day: number, sets: SetValues[], logFields: LogField[] = ['reps', 'weight']) => {
    const shot = snapshot();
    shot.exercises[0]!.logFields = logFields;
    const input = { planId, dayId, localDate: date(day), snapshot: shot };
    const id = await startSession(db, user, input, on(day));
    for (const [setIndex, values] of sets.entries())
      await saveSet(
        db,
        user,
        {
          sessionId: id,
          exercisePosition: 0,
          setIndex,
          loggedAt: on(day, setIndex + 1).toISOString(),
          logFields,
          values,
        },
        on(day, setIndex + 1),
      );
    await finishSession(db, user, id, 'completed', on(day, 30));
    return id;
  };

it('reads volume, workouts, weight and the exercises that have results', async () => {
  const { db, train } = await fixture();
  await train(2, [
    { reps: 8, weight: 60 },
    { reps: 6, weight: 60 },
  ]);
  await train(
    5,
    [{ repsLeft: 10, repsRight: 8, reps: 8, weight: 20 }],
    ['reps', 'weight', 'sides'],
  );
  await saveWeight(db, user, { date: date(3), weightKg: 80 }, on(3));
  const data = await readProgress(db, user, date(1), date(9));
  expect(data.volume).toEqual([
    { date: date(2), value: 840 },
    { date: date(5), value: 360 },
  ]);
  expect(data.workouts.map((w) => w.date)).toEqual([date(2), date(5)]);
  expect(data.weight).toEqual([{ date: date(3), value: 80 }]);
  expect(data.exercises).toEqual([{ exerciseId: BENCH, sessions: 2, metric: 'oneRepMax' }]);
  expect((await readProgress(db, user, date(3), date(4))).volume).toEqual([]);
  expect(await countWorkouts(db, user)).toBe(2);
});

it('charts the best of each day, and follows a deleted workout', async () => {
  const { db, train } = await fixture();
  await train(2, [
    { reps: 10, weight: 60 },
    { reps: 1, weight: 70 },
  ]);
  const later = await train(5, [{ reps: 5, weight: 80 }]);
  const read = () => readStrength(db, user, BENCH, 'oneRepMax', date(1), date(9));
  expect((await read()).map((p) => Math.round(p.value * 10) / 10)).toEqual([80, 93.3]);
  await deleteSession(db, user, later, on(6));
  expect(await read()).toHaveLength(1);
});

it('calls a best a record only when it beat an earlier session', async () => {
  const { db, train } = await fixture();
  await train(2, [{ reps: 5, weight: 60 }]);
  expect(await readBests(db, user, date(1), date(9))).toEqual([]);
  await train(5, [{ reps: 5, weight: 70 }]);
  await train(7, [{ reps: 5, weight: 65 }]);
  expect(await readBests(db, user, date(1), date(9))).toMatchObject([
    { exerciseId: BENCH, date: date(5), weight: 70, reps: 5 },
  ]);
  expect(await readBests(db, user, date(6), date(9))).toEqual([]);
});
