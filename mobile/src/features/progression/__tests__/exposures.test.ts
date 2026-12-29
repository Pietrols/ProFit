import { describe, expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import {
  listDays,
  listPlans,
  listPlanExercises,
  saveDay,
  savePlan,
  savePlanExercise,
} from '../../plans/plans';
import type { PlanExerciseInput } from '../../plans/types';
import { sessionSnapshot } from '../../workouts/logic';
import { finishSession, saveSet, startSession, updateSession } from '../../workouts/workouts';
import { acceptSuggestion, readDayProgress } from '../exposures';
import { suggestNext } from '../progression';

const user = '00000000-0000-4000-8000-000000000001';
const at = (minute: number) => new Date(Date.UTC(2026, 9, 9, 9, minute));
const kg = (value: number) => `${value} kg`;

async function fixture(patch: Partial<PlanExerciseInput> = {}) {
  const db = await testDatabase();
  const planId = await savePlan(
    db,
    user,
    { name: 'Plan', shape: 'cycle', difficulty: 'standard', active: true },
    at(0),
  );
  const day = { planId, position: 0, weekday: null, name: 'Push', restDay: false };
  const dayId = await saveDay(db, user, day, at(0));
  const bench: PlanExerciseInput = {
    dayId,
    exerciseId: 'Bench',
    position: 0,
    sets: 2,
    targetReps: 8,
    targetTimeSeconds: null,
    targetDistanceMetres: null,
    restSeconds: 60,
    logFields: ['reps', 'weight'],
    targetWeightKg: null,
    progression: { rule: 'weight', step: 2.5, repMin: null, repMax: null },
    ...patch,
  };
  await savePlanExercise(db, user, bench, at(0));
  async function train(start: number, reps: number[], weight: number, easier = false) {
    const plan = (await listPlans(db, user))[0]!;
    const days = await listDays(db, user, planId);
    const exercises = await listPlanExercises(db, user, dayId);
    const snapshot = sessionSnapshot(plan, days[0]!, exercises, new Map([['Bench', 'Bench']]));
    const input = { planId, dayId, localDate: '2026-10-09', snapshot };
    const id = await startSession(db, user, input, at(start));
    if (easier) await updateSession(db, user, id, { notes: '', easierToday: true }, at(start));
    for (const [setIndex, count] of reps.entries())
      await saveSet(
        db,
        user,
        {
          sessionId: id,
          exercisePosition: 0,
          setIndex,
          loggedAt: at(start + 1).toISOString(),
          logFields: ['reps', 'weight'],
          values: { reps: count, weight },
        },
        at(start + 1),
      );
    await finishSession(db, user, id, 'completed', at(start + 2));
    return id;
  }
  const next = async () => {
    const [row] = await readDayProgress(db, user, dayId);
    return { ...row!, suggestion: suggestNext(row!.exercise, row!.history, kg) };
  };
  return { db, dayId, bench, train, next };
}

describe('progress from the log', () => {
  it('suggests, applies on accept, then goes quiet until the next session', async () => {
    const { db, train, next } = await fixture();
    const first = await train(1, [8, 8], 60);
    const { exercise, suggestion } = await next();
    expect(suggestion).toMatchObject({ sessionId: first, change: { targetWeightKg: 62.5 } });
    await acceptSuggestion(db, user, exercise, suggestion!, at(5));
    const after = await next();
    expect(after.exercise.targetWeightKg).toBe(62.5);
    expect(after.suggestion).toBeNull();
    await train(10, [8, 8], 62.5);
    expect((await next()).suggestion?.change).toEqual({ targetWeightKg: 65 });
  });

  it('reads the newest session first and marks easier days', async () => {
    const { train, next } = await fixture();
    await train(1, [8, 8], 60);
    await train(10, [6, 6], 40, true);
    const { history, suggestion } = await next();
    expect(history.map((row) => row.easier)).toEqual([true, false]);
    expect(suggestion?.change).toEqual({ targetWeightKg: 62.5 });
  });

  it('will not overwrite an edit made after the suggestion was shown', async () => {
    const { db, bench, train, next } = await fixture();
    await train(1, [8, 8], 60);
    const { exercise, suggestion } = await next();
    await savePlanExercise(db, user, { ...bench, targetReps: 5 }, at(5), exercise.id);
    await expect(acceptSuggestion(db, user, exercise, suggestion!, at(6))).rejects.toThrow(
      'plan changed',
    );
  });

  it('reads nothing when no exercise asks for suggestions', async () => {
    const { db, dayId, train } = await fixture({ progression: null });
    await train(1, [8, 8], 60);
    expect(await readDayProgress(db, user, dayId)).toEqual([]);
  });
});
