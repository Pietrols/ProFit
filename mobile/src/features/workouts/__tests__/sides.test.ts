import { describe, expect, it } from 'vitest';
import { performedVolume, personalRecords, prefillFromSets, type ExerciseSet } from '../logic';
import { validateLoggedValues, validateSnapshotExercise } from '../model';
import { isComplete, withSides } from '../sides';
import type { SetValues, SnapshotExercise } from '../types';
import { parseSetDraft, setDraft } from '../workoutForm';
import { at, sessionId } from './fixtures';
import { setLogId } from '../identity';

const logFields = ['reps', 'weight', 'sides'] as const;
const exercise: SnapshotExercise = {
  exerciseId: 'One_Arm_Row',
  name: 'One arm row',
  sets: 3,
  targetReps: 10,
  targetTimeSeconds: null,
  targetDistanceMetres: null,
  restSeconds: 60,
  logFields: [...logFields],
};
const result = (
  n: number,
  values: SetValues,
  fields = [...logFields] as string[],
): ExerciseSet => ({
  exerciseId: exercise.exerciseId,
  log: {
    id: setLogId(sessionId, 0, n),
    sessionId,
    exercisePosition: 0,
    setIndex: n,
    loggedAt: at(n).toISOString(),
    updatedAt: at(n).toISOString(),
    logFields: fields as SnapshotExercise['logFields'],
    values,
  },
});

describe('left and right logging', () => {
  it('counts only what both sides managed, and all of the work done', () => {
    const values = withSides({ repsLeft: 10, repsRight: 8, weight: 20 });
    expect(values.reps).toBe(8);
    expect(validateLoggedValues(logFields, values)).toBeNull();
    expect(performedVolume([result(0, values).log])).toBe(20 * 18);
    expect(personalRecords(result(0, values), []).map((r) => r.metric)).toContain('repsAtWeight');
  });

  it('keeps one side as an incomplete set and never fills in the other', () => {
    const typed = parseSetDraft({ repsLeft: '10', weight: '20' }, logFields, 'metric', {});
    expect(typed).toEqual({ repsLeft: 10, weight: 20 });
    expect(validateLoggedValues(logFields, typed)).toBeNull();
    expect(isComplete({ logFields: [...logFields], values: typed })).toBe(false);
    expect(performedVolume([result(0, typed).log])).toBe(0);
    expect(personalRecords(result(0, typed), [])).toEqual([]);
  });

  it('rejects reps that do not match the two sides', () => {
    expect(validateLoggedValues(logFields, { repsLeft: 10, repsRight: 8, reps: 10 })).toBeTruthy();
    expect(validateLoggedValues(logFields, { reps: 10 })).toBeTruthy();
    expect(validateLoggedValues(['reps'], { repsLeft: 10 })).toBeTruthy();
    expect(validateSnapshotExercise({ ...exercise, logFields: ['weight', 'sides'] })).toBeTruthy();
  });

  it('prefills each side and never compares per-side load with a two-handed load', () => {
    const together = result(1, { reps: 10, weight: 60 }, ['reps', 'weight']);
    const oneSide = result(2, { repsLeft: 10, repsRight: 10, reps: 10, weight: 22 });
    const targets = { targetReps: 10, targetTimeSeconds: null, targetDistanceMetres: null };
    expect(prefillFromSets(exercise, targets, [together, oneSide])).toEqual({
      reps: 10,
      repsLeft: 10,
      repsRight: 10,
      weight: 22,
    });
    expect(prefillFromSets(exercise, targets, [together]).weight).toBeUndefined();
    const heaviest = personalRecords(oneSide, [together]).find(
      (r) => r.metric === 'heaviestWeight',
    );
    expect(heaviest).toMatchObject({ value: 22, previousBest: null });
  });

  it('restores typed sides from a draft', () => {
    const saved: SetValues = { reps: 9, repsLeft: 10, repsRight: 9, weight: 20 };
    const draft = setDraft(saved, 'imperial');
    expect(parseSetDraft(draft, logFields, 'imperial', saved)).toEqual(saved);
  });
});
