import type { Database } from '../../lib/db/database';
import type { Bundle } from '../community/bundle';
import type { Exercise } from '../exercises/types';
import { defaultLogFields } from '../plans/logic';
import { defaultProgression } from '../plans/progressionRules';
import { listPlanExercises, savePlanExercise } from '../plans/plans';
import type { PlanExercise } from '../plans/types';
import type { CoachChange, CoachPlan } from './api';

// Turns what the coach proposes into things the app already knows how to show and save. The phone
// checks everything again: an answer from a server is still input.

type Find = (exerciseId: string) => Exercise | null;

// A coach plan becomes the same bundle as a shared plan, so preview and saving are one code path.
export function planBundle(plan: CoachPlan, find: Find): Bundle {
  const days = plan.days.map((day) => ({
    name: day.name,
    weekday: plan.shape === 'weekly' ? day.weekday : null,
    restDay: day.restDay,
    exercises: day.exercises.map((proposed) => {
      const exercise = find(proposed.exerciseId);
      if (!exercise || exercise.origin === 'custom')
        throw new Error('The coach used an exercise this app does not have. Ask again.');
      const { targetReps, targetTimeSeconds } = proposed;
      return {
        ref: exercise.id,
        sets: proposed.sets,
        targetReps,
        targetTimeSeconds,
        targetDistanceMetres: null,
        restSeconds: proposed.restSeconds,
        logFields: logFieldsFor(exercise, targetTimeSeconds !== null),
        progression:
          targetTimeSeconds !== null
            ? defaultProgression('time', null)
            : defaultProgression(exercise.tracking, targetReps),
      };
    }),
  }));
  if (!days.some((day) => day.exercises.length)) throw new Error('The coach sent an empty plan.');
  return { version: 1, shape: plan.shape, difficulty: 'standard', days, customExercises: [] };
}

function logFieldsFor(exercise: Exercise, timed: boolean) {
  const usual = defaultLogFields(exercise.tracking);
  if (timed)
    return usual.includes('time') ? usual : [...usual.filter((f) => f !== 'reps'), 'time' as const];
  return usual.includes('reps') ? usual : ['reps' as const];
}

export type ProposedChange = {
  change: CoachChange;
  exercise: PlanExercise;
  title: string;
  before: string;
  after: string;
};

const describe = (exercise: PlanExercise, name: string) =>
  [
    `${name}: ${exercise.sets} ${exercise.sets === 1 ? 'set' : 'sets'}`,
    exercise.targetReps !== null ? `${exercise.targetReps} reps` : null,
    exercise.targetTimeSeconds !== null ? `${exercise.targetTimeSeconds} seconds` : null,
    `${exercise.restSeconds} s rest`,
  ]
    .filter(Boolean)
    .join(', ');

// The plan exercise as it would be after the change. A replacement starts without a weight,
// because the old one belongs to a different exercise.
export function changedExercise(
  exercise: PlanExercise,
  change: CoachChange,
  find: Find,
): PlanExercise {
  const next: PlanExercise = {
    ...exercise,
    sets: change.sets ?? exercise.sets,
    restSeconds: change.restSeconds ?? exercise.restSeconds,
  };
  let timed = exercise.targetTimeSeconds !== null;
  if (change.action === 'replace') {
    const replacement = change.exerciseId ? find(change.exerciseId) : null;
    if (!replacement) throw new Error('The coach used an exercise this app does not have.');
    timed = change.targetTimeSeconds !== null || replacement.tracking === 'time';
    const reps = change.targetReps ?? exercise.targetReps;
    Object.assign(next, {
      exerciseId: replacement.id,
      targetReps: timed ? null : reps,
      targetTimeSeconds: timed ? (change.targetTimeSeconds ?? exercise.targetTimeSeconds) : null,
      targetDistanceMetres: null,
      targetWeightKg: null,
      logFields: logFieldsFor(replacement, timed),
      progression: timed
        ? defaultProgression('time', null)
        : defaultProgression(replacement.tracking, reps),
    });
    return next;
  }
  next.targetReps = change.targetReps ?? exercise.targetReps;
  next.targetTimeSeconds = change.targetTimeSeconds ?? exercise.targetTimeSeconds;
  return next;
}

// Changes that still fit the plan on this phone. One about an exercise deleted since is dropped.
export function readableChanges(
  changes: readonly CoachChange[],
  exercises: readonly PlanExercise[],
  find: Find,
): ProposedChange[] {
  return changes.flatMap((change) => {
    const exercise = exercises.find((row) => row.id === change.planExerciseId);
    if (!exercise) return [];
    const nameOf = (id: string) => find(id)?.name ?? 'Exercise';
    try {
      const after = changedExercise(exercise, change, find);
      const texts = [exercise, after].map((row) => describe(row, nameOf(row.exerciseId)));
      if (texts[0] === texts[1]) return [];
      const title =
        change.action === 'replace'
          ? `Swap ${nameOf(exercise.exerciseId)} for ${nameOf(after.exerciseId)}`
          : `Change ${nameOf(exercise.exerciseId)}`;
      return [{ change, exercise, title, before: texts[0]!, after: texts[1]! }];
    } catch {
      return [];
    }
  });
}

export async function applyChange(
  db: Database,
  userId: string,
  { exercise, change }: ProposedChange,
  find: Find,
  now: Date,
): Promise<void> {
  const current = (await listPlanExercises(db, userId, exercise.dayId)).find(
    (row) => row.id === exercise.id,
  );
  if (!current) throw new Error('This exercise is no longer in your plan.');
  if (JSON.stringify(current) !== JSON.stringify(exercise))
    throw new Error('Your plan changed since this review. Ask for a new one.');
  await savePlanExercise(db, userId, changedExercise(current, change, find), now, current.id);
}
