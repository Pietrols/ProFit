import { expect, it } from 'vitest';
import { historyExerciseIds, prefillHistoryRequests } from '../historyRequests';
import { session, sessionId } from './fixtures';

it('requests only historical fields that targets cannot supply and deduplicates repeated exercises', () => {
  const current = { ...session(), id: sessionId, updatedAt: session().startedAt };
  expect(prefillHistoryRequests(current)).toEqual([
    { exerciseId: 'Barbell_Bench_Press', field: 'weight', sides: false },
  ]);
  const exercise = current.snapshot.exercises[0]!;
  exercise.targetReps = null;
  exercise.logFields = ['reps', 'weight', 'time', 'distance', 'rest', 'RPE', 'notes', 'done'];
  current.snapshot.exercises.push({ ...exercise });
  expect(prefillHistoryRequests(current)).toEqual([
    { exerciseId: exercise.exerciseId, field: 'weight', sides: false },
    { exerciseId: exercise.exerciseId, field: 'reps', sides: false },
    { exerciseId: exercise.exerciseId, field: 'time', sides: false },
    { exerciseId: exercise.exerciseId, field: 'distance', sides: false },
  ]);
  current.snapshot.exercises.forEach((e) => {
    e.targetTimeSeconds = 30;
    e.targetDistanceMetres = 10;
  });
  expect(prefillHistoryRequests(current).map((r) => r.field)).toEqual(['weight', 'reps']);
});

it('avoids history preparation for notes and target-only fields but retains timed record comparisons', () => {
  const current = { ...session(), id: sessionId, updatedAt: session().startedAt };
  const exercise = current.snapshot.exercises[0]!;
  exercise.logFields = ['notes', 'done', 'rest', 'reps'];
  expect(historyExerciseIds(current)).toEqual([]);
  exercise.targetReps = null;
  expect(historyExerciseIds(current)).toEqual([exercise.exerciseId]);
  exercise.logFields = ['time'];
  exercise.targetTimeSeconds = 30;
  expect(prefillHistoryRequests(current)).toEqual([]);
  expect(historyExerciseIds(current)).toEqual([exercise.exerciseId]);
});
