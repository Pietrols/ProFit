import { describe, expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import { copyShare } from '../../community/copyShare';
import { builtInExercise } from '../../exercises/library';
import {
  listDays,
  listPlanExercises,
  listPlans,
  saveDay,
  savePlan,
  savePlanExercise,
} from '../../plans/plans';
import type { CoachChange, CoachPlan } from '../api';
import { applyChange, planBundle, readableChanges } from '../proposals';

const user = '00000000-0000-4000-8000-000000000001';
const now = new Date('2026-10-09T09:00:00Z');
const find = builtInExercise;
const proposed = (
  exerciseId: string,
  targetReps: number | null,
  seconds: number | null = null,
) => ({
  exerciseId,
  sets: 3,
  targetReps,
  targetTimeSeconds: seconds,
  restSeconds: 60,
});
const plan: CoachPlan = {
  title: 'Two days',
  reason: 'You asked for two.',
  shape: 'cycle',
  days: [
    {
      name: 'A',
      weekday: 3,
      restDay: false,
      exercises: [proposed('Barbell_Squat', 8), proposed('Plank', null, 30)],
    },
    { name: 'Off', weekday: null, restDay: true, exercises: [] },
  ],
};
const adjust: CoachChange = {
  planExerciseId: '',
  action: 'adjust',
  sets: null,
  targetReps: 6,
  targetTimeSeconds: null,
  restSeconds: 120,
  exerciseId: null,
  reason: 'You got 6 of 8 on 7 October.',
};

describe('a coach plan', () => {
  it('saves through the same path as a shared plan, inactive and with rules', async () => {
    const db = await testDatabase();
    const content = planBundle(plan, find);
    await copyShare(db, user, { title: plan.title, content }, [], now);
    const [saved] = await listPlans(db, user);
    expect(saved).toMatchObject({ name: 'Two days', active: false, difficulty: 'standard' });
    const [day] = await listDays(db, user, saved!.id);
    expect(day).toMatchObject({ name: 'A', weekday: null });
    expect(await listPlanExercises(db, user, day!.id)).toMatchObject([
      { exerciseId: 'Barbell_Squat', targetReps: 8, progression: { rule: 'weight' } },
      { exerciseId: 'Plank', targetTimeSeconds: 30, progression: { rule: 'time' } },
    ]);
  });

  it('refuses an exercise this app does not have, and an empty plan', () => {
    const invented = structuredClone(plan);
    invented.days[0]!.exercises[0]!.exerciseId = 'Moon_Press';
    expect(() => planBundle(invented, find)).toThrow('does not have');
    expect(() => planBundle({ ...plan, days: [plan.days[1]!] }, find)).toThrow('empty');
  });
});

describe('a review', () => {
  async function fixture() {
    const db = await testDatabase();
    const planId = await savePlan(
      db,
      user,
      { name: 'P', shape: 'cycle', difficulty: 'standard', active: true },
      now,
    );
    const day = { planId, position: 0, weekday: null, name: 'Legs', restDay: false };
    const dayId = await saveDay(db, user, day, now);
    const squat = {
      ...proposed('Barbell_Squat', 8),
      dayId,
      position: 0,
      targetDistanceMetres: null,
      logFields: ['reps' as const, 'weight' as const],
      targetWeightKg: 100,
      progression: null,
    };
    await savePlanExercise(db, user, squat, now);
    const read = () => listPlanExercises(db, user, dayId);
    return { db, read };
  }

  it('shows before and after, and changes only what was proposed', async () => {
    const { db, read } = await fixture();
    const before = await read();
    const change = { ...adjust, planExerciseId: before[0]!.id };
    const [row] = readableChanges([change], before, find);
    expect(row).toMatchObject({
      title: 'Change Barbell Squat',
      before: 'Barbell Squat: 3 sets, 8 reps, 60 s rest',
      after: 'Barbell Squat: 3 sets, 6 reps, 120 s rest',
    });
    await applyChange(db, user, row!, find, now);
    expect(await read()).toEqual([{ ...before[0]!, targetReps: 6, restSeconds: 120 }]);
    await expect(applyChange(db, user, row!, find, now)).rejects.toThrow('plan changed');
  });

  it('swaps an exercise without carrying its weight over', async () => {
    const { db, read } = await fixture();
    const before = await read();
    const swap: CoachChange = {
      ...adjust,
      planExerciseId: before[0]!.id,
      action: 'replace',
      exerciseId: 'Goblet_Squat',
      targetReps: null,
    };
    const [row] = readableChanges([swap], before, find);
    expect(row?.title).toBe('Swap Barbell Squat for Goblet Squat');
    await applyChange(db, user, row!, find, now);
    expect((await read())[0]).toMatchObject({
      exerciseId: 'Goblet_Squat',
      targetReps: 8,
      targetWeightKg: null,
    });
  });

  it('drops changes that no longer fit or change nothing', async () => {
    const { read } = await fixture();
    const rows = await read();
    const id = rows[0]!.id;
    const same = { ...adjust, planExerciseId: id, targetReps: 8, restSeconds: 60 };
    const gone = { ...adjust, planExerciseId: 'deleted' };
    const invented = {
      ...adjust,
      planExerciseId: id,
      action: 'replace' as const,
      exerciseId: 'Moon_Press',
    };
    expect(readableChanges([same, gone, invented], rows, find)).toEqual([]);
  });
});
