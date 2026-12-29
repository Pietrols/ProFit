import type { Exercise } from '../exercises/types';
import type { DayInput, Plan, PlanDay, PlanExercise, PlanExerciseInput } from '../plans/types';

// A shared plan as a self-contained bundle, and back into someone's own plan.
// Mirrors backend/src/community/schemas.ts, which refuses any field not listed here.

export type BundleExercise = Omit<
  PlanExerciseInput,
  'dayId' | 'exerciseId' | 'position' | 'targetWeightKg'
> & { ref: string }; // A built-in exercise id, or custom:N.
export type BundleDay = {
  name: string;
  weekday: number | null;
  restDay: boolean;
  exercises: BundleExercise[];
};
export type BundleCustomExercise = {
  name: string;
  category: Exercise['category'];
  equipment: Exercise['equipment'];
  primaryMuscles: Exercise['primary'];
  secondaryMuscles: Exercise['secondary'];
  tracking: Exercise['tracking'];
  instructions: string | null;
  photoId: string | null;
};
export type Bundle = {
  version: 1;
  shape: Plan['shape'];
  difficulty: Plan['difficulty'];
  days: BundleDay[];
  customExercises: BundleCustomExercise[];
};

const customIndex = (ref: string) => (/^custom:\d{1,2}$/.test(ref) ? Number(ref.slice(7)) : null);
const inOrder = <T extends { position: number; id: string }>(rows: readonly T[]) =>
  [...rows].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

// The user's own target weights are left out on purpose: they are about the person, not the plan.
export function toBundle(
  plan: Pick<Plan, 'shape' | 'difficulty'>,
  days: readonly PlanDay[],
  exercises: readonly PlanExercise[],
  find: (exerciseId: string) => Exercise | null,
): Bundle {
  const customRefs = new Map<string, string>();
  const customExercises: BundleCustomExercise[] = [];
  const refFor = (exerciseId: string): string => {
    const exercise = find(exerciseId);
    if (!exercise) throw new Error('This plan uses an exercise you deleted. Replace it first.');
    if (exercise.origin !== 'custom') return exerciseId;
    const known = customRefs.get(exerciseId);
    if (known) return known;
    const ref = `custom:${customExercises.length}`;
    customRefs.set(exerciseId, ref);
    customExercises.push({
      name: exercise.name,
      category: exercise.category,
      equipment: exercise.equipment,
      primaryMuscles: [...exercise.primary],
      secondaryMuscles: [...exercise.secondary],
      tracking: exercise.tracking,
      instructions: exercise.instructions.join('\n').trim() || null,
      photoId: exercise.photoId,
    });
    return ref;
  };
  const shared = inOrder(days).map((day) => ({
    name: day.name,
    weekday: day.weekday,
    restDay: day.restDay,
    exercises: day.restDay
      ? []
      : inOrder(exercises.filter((exercise) => exercise.dayId === day.id)).map((exercise) => ({
          ref: refFor(exercise.exerciseId),
          sets: exercise.sets,
          targetReps: exercise.targetReps,
          targetTimeSeconds: exercise.targetTimeSeconds,
          targetDistanceMetres: exercise.targetDistanceMetres,
          restSeconds: exercise.restSeconds,
          logFields: [...exercise.logFields],
          progression: exercise.progression ? { ...exercise.progression } : null,
        })),
  }));
  if (!shared.some((day) => day.exercises.length))
    throw new Error('Add at least one exercise before sharing.');
  return {
    version: 1,
    shape: plan.shape,
    difficulty: plan.difficulty,
    days: shared,
    customExercises,
  };
}

export type CopiedPlan = {
  days: { input: Omit<DayInput, 'planId'>; exercises: Omit<PlanExerciseInput, 'dayId'>[] }[];
};

// Plan rows for a copy. customIds holds the new id of each custom exercise, in bundle order.
export function fromBundle(bundle: Bundle, customIds: readonly string[]): CopiedPlan {
  return {
    days: bundle.days.map((day, position) => ({
      input: { position, weekday: day.weekday, name: day.name, restDay: day.restDay },
      exercises: day.exercises.map(({ ref, ...targets }, index) => {
        const custom = customIndex(ref);
        const exerciseId = custom === null ? ref : customIds[custom];
        if (!exerciseId) throw new Error('This plan is missing one of its exercises.');
        return { ...targets, exerciseId, position: index, targetWeightKg: null };
      }),
    })),
  };
}

export const refName = (
  bundle: Bundle,
  ref: string,
  find: (exerciseId: string) => Exercise | null,
): string => {
  const custom = customIndex(ref);
  if (custom !== null) return bundle.customExercises[custom]?.name ?? 'Exercise';
  return find(ref)?.name ?? 'Exercise from a newer ProFit';
};
