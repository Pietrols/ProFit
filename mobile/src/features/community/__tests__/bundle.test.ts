import { describe, expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import {
  listCustomExercises,
  saveCustomExercise,
  type CustomExerciseInput,
} from '../../exercises/customExercises';
import { builtInExercise } from '../../exercises/library';
import type { Exercise } from '../../exercises/types';
import {
  deletePlan,
  listDays,
  listPlanExercises,
  listPlans,
  saveDay,
  savePlan,
  savePlanExercise,
} from '../../plans/plans';
import type { PlanExerciseInput } from '../../plans/types';
import { toBundle } from '../bundle';
import { copyShare } from '../copyShare';

const james = '00000000-0000-4000-8000-000000000001';
const mary = '00000000-0000-4000-8000-000000000002';
const now = new Date('2026-10-09T09:00:00Z');
const custom: CustomExerciseInput = {
  name: 'Log carry',
  category: 'strongman',
  equipment: 'other',
  primary: ['traps'],
  secondary: [],
  tracking: 'weight_reps',
  instructions: 'Lift it.\nWalk.',
  photoId: '00000000-0000-4000-8000-000000000099',
};
const target = (dayId: string, exerciseId: string, position: number): PlanExerciseInput => ({
  dayId,
  exerciseId,
  position,
  sets: 3,
  targetReps: 5,
  targetTimeSeconds: null,
  targetDistanceMetres: null,
  restSeconds: 90,
  logFields: ['reps', 'weight'],
  targetWeightKg: 120,
  progression: { rule: 'weight', step: 2.5, repMin: null, repMax: null },
});

async function jamesPlan() {
  const db = await testDatabase();
  const customId = await saveCustomExercise(db, james, custom, now);
  const planId = await savePlan(
    db,
    james,
    { name: 'Strong', shape: 'cycle', difficulty: 'hard', active: true },
    now,
  );
  const day = { planId, weekday: null };
  const legs = await saveDay(db, james, { ...day, position: 0, name: 'Legs', restDay: false }, now);
  await saveDay(db, james, { ...day, position: 1, name: 'Off', restDay: true }, now);
  await savePlanExercise(db, james, target(legs, customId, 1), now);
  await savePlanExercise(db, james, target(legs, 'Barbell_Squat', 0), now);
  await savePlanExercise(db, james, target(legs, customId, 2), now);
  const mine = await listCustomExercises(db, james);
  const find = (id: string): Exercise | null =>
    builtInExercise(id) ?? mine.find((exercise) => exercise.id === id) ?? null;
  const plan = (await listPlans(db, james))[0]!;
  const days = await listDays(db, james, planId);
  const exercises = await listPlanExercises(db, james, legs);
  return { db, plan, days, exercises, find, customId };
}

describe('sharing a plan', () => {
  it('bundles each custom exercise once and leaves personal weights and ids out', async () => {
    const { plan, days, exercises, find, customId } = await jamesPlan();
    const bundle = toBundle(plan, days, exercises, find);
    expect(bundle.days.map((day) => day.exercises.map((e) => e.ref))).toEqual([
      ['Barbell_Squat', 'custom:0', 'custom:0'],
      [],
    ]);
    expect(bundle.customExercises).toHaveLength(1);
    expect(bundle.customExercises[0]).toMatchObject({ instructions: 'Lift it.\nWalk.' });
    const sent = JSON.stringify(bundle);
    for (const secret of ['120', customId, james, plan.id]) expect(sent).not.toContain(secret);
  });

  it('refuses an empty plan and one with a deleted exercise', async () => {
    const { plan, days, exercises, find } = await jamesPlan();
    expect(() => toBundle(plan, days, [], find)).toThrow('at least one exercise');
    expect(() => toBundle(plan, days, exercises, () => null)).toThrow('you deleted');
  });
});

describe('copying a plan', () => {
  it('makes an independent, inactive plan that survives the original', async () => {
    const { db, plan, days, exercises, find } = await jamesPlan();
    const content = toBundle(plan, days, exercises, find);
    const share = { title: 'Strong by James', content };
    const copyId = await copyShare(db, mary, share, ['new-photo'], now);
    await savePlan(db, james, { ...plan, name: 'Changed' }, now, plan.id);
    await deletePlan(db, james, plan.id, now);

    expect(await listPlans(db, mary)).toMatchObject([
      { id: copyId, name: 'Strong by James', shape: 'cycle', difficulty: 'hard', active: false },
    ]);
    const [legs, off] = await listDays(db, mary, copyId);
    expect([legs!.name, off!.restDay]).toEqual(['Legs', true]);
    const copied = await listPlanExercises(db, mary, legs!.id);
    const [own] = await listCustomExercises(db, mary);
    expect(own).toMatchObject({ name: 'Log carry', photoId: 'new-photo' });
    expect(copied.map((e) => e.exerciseId)).toEqual(['Barbell_Squat', own!.id, own!.id]);
    expect(copied.every((e) => e.targetWeightKg === null && e.progression?.step === 2.5)).toBe(
      true,
    );
    const ids = new Set(exercises.map((e) => e.id));
    expect(copied.some((e) => ids.has(e.id))).toBe(false);
  });

  it('saves nothing when any part is broken', async () => {
    const { db, plan, days, exercises, find } = await jamesPlan();
    const content = toBundle(plan, days, exercises, find);
    content.customExercises = [];
    await expect(copyShare(db, mary, { title: 'Broken', content }, [], now)).rejects.toThrow(
      'missing one of its exercises',
    );
    expect(await listPlans(db, mary)).toEqual([]);
  });
});
