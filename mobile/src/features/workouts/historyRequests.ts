import { logsSides } from './sides';
import type { SnapshotExercise, WorkoutSession } from './types';

export type PrefillHistoryField = 'weight' | 'reps' | 'time' | 'distance';
export type PrefillRequest = { exerciseId: string; field: PrefillHistoryField; sides: boolean };

export function historyExerciseIds(session: WorkoutSession): string[] {
  return historyIdsForExercises(session.snapshot.exercises);
}
export function historyIdsForExercises(exercises: readonly SnapshotExercise[]): string[] {
  return [
    ...new Set([
      ...prefillRequestsForExercises(exercises).map((request) => request.exerciseId),
      ...exercises.filter((e) => e.logFields.includes('time')).map((e) => e.exerciseId),
    ]),
  ];
}
export function prefillHistoryRequests(session: WorkoutSession) {
  return prefillRequestsForExercises(session.snapshot.exercises);
}
export function prefillRequestsForExercises(exercises: readonly SnapshotExercise[]) {
  const requests = new Map<string, PrefillRequest>();
  for (const exercise of exercises) {
    const sides = logsSides(exercise.logFields);
    const needs: [PrefillHistoryField, boolean][] = [
      ['weight', true],
      ['reps', exercise.targetReps === null],
      ['time', exercise.targetTimeSeconds === null],
      ['distance', exercise.targetDistanceMetres === null],
    ];
    for (const [field, missingTarget] of needs) {
      if (missingTarget && exercise.logFields.includes(field))
        requests.set(`${exercise.exerciseId}/${field}/${sides}`, {
          exerciseId: exercise.exerciseId,
          field,
          sides,
        });
    }
  }
  return [...requests.values()];
}
