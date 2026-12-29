import type { Tracking } from '../exercises/types';
import type { Progression } from './types';

const whole = (value: number | null, min: number, max: number) =>
  value !== null && Number.isInteger(value) && value >= min && value <= max;

// Mirrors progressionRule in backend/src/sync/collections.ts.
export function validateProgression(value: Progression): string | null {
  const { rule, step, repMin, repMax } = value;
  if (!['weight', 'range', 'time'].includes(rule)) return 'Choose how this exercise moves forward.';
  if (!Number.isFinite(step) || step < 0 || step > 600) return 'Enter a step of up to 600.';
  if (rule !== 'range') return step > 0 ? null : 'Enter how much to add each time.';
  if (!whole(repMin, 1, 1000) || !whole(repMax, 1, 1000))
    return 'Enter the lowest and highest reps.';
  return repMin! < repMax! ? null : 'The highest reps must be above the lowest.';
}

// A sensible start for a new plan exercise. The user can change or switch it off.
export function defaultProgression(
  tracking: Tracking,
  targetReps: number | null,
): Progression | null {
  switch (tracking) {
    case 'weight_reps':
      return { rule: 'weight', step: 2.5, repMin: null, repMax: null };
    case 'reps':
      // No load to add, so reps climb by up to five before the app suggests something harder.
      return targetReps === null
        ? null
        : { rule: 'range', step: 0, repMin: targetReps, repMax: targetReps + 5 };
    case 'time':
      return { rule: 'time', step: 5, repMin: null, repMax: null };
    case 'distance_time':
      return null;
  }
}
