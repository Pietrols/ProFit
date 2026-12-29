import { describe, expect, it } from 'vitest';
import {
  activityFactor,
  calorieTarget,
  macroTargets,
  restingCalories,
  type TargetProfile,
} from '../targets';

const adult: TargetProfile = {
  goal: 'general_fitness',
  birthYear: 1996,
  sex: 'male',
  heightCm: 180,
  daysPerWeek: 4,
  calorieTarget: null,
};
const kcal = (patch: Partial<TargetProfile>, weight: number | null = 80) => {
  const target = calorieTarget({ ...adult, ...patch }, weight, 2026);
  return target.kind === 'target' ? target.kcal : target;
};

describe('calorie target', () => {
  it('follows Mifflin-St Jeor by hand: 10x80 + 6.25x180 - 5x30 + 5 = 1780', () => {
    expect(restingCalories(80, 180, 30, 'male')).toBe(1780);
    expect(restingCalories(80, 180, 30, 'female')).toBe(1614);
    expect(restingCalories(80, 180, 30, null)).toBe(1697);
    expect(kcal({})).toBe(2760); // 1780 x 1.55 = 2759
  });

  it('adjusts for the goal and explains itself', () => {
    expect(kcal({ goal: 'weight_loss' })).toBe(2350);
    expect(kcal({ goal: 'bodybuilding' })).toBe(3030);
    expect(calorieTarget({ ...adult, goal: 'weight_loss' }, 80, 2026)).toMatchObject({
      source: 'calculated',
      explanation:
        'About 2760 kcal keeps your weight steady, then 15 percent less to lose weight steadily.',
    });
  });

  it('uses training days for activity and the lowest factor when unknown', () => {
    expect([null, 1, 2, 3, 5, 6, 7].map(activityFactor)).toEqual([
      1.375, 1.375, 1.375, 1.55, 1.55, 1.725, 1.725,
    ]);
  });

  it('says what is missing instead of guessing', () => {
    expect(kcal({ birthYear: null, heightCm: null }, null)).toEqual({
      kind: 'missing',
      missing: ['birth year', 'height', 'weight'],
    });
    expect(kcal({ heightCm: null, calorieTarget: 2200 }, null)).toBe(2200);
  });

  it('sets no target for anyone under 18, even with a manual number', () => {
    expect(kcal({ birthYear: 2010 })).toEqual({ kind: 'underage' });
    expect(kcal({ birthYear: 2010, calorieTarget: 1500 })).toEqual({ kind: 'underage' });
  });

  it('never cuts below the floor or cuts food for someone underweight', () => {
    const small = { sex: 'female' as const, heightCm: 150, birthYear: 1950, daysPerWeek: 1 };
    expect(kcal({ ...small, goal: 'weight_loss' }, 45)).toBe(1200);
    const thin = calorieTarget({ ...adult, goal: 'weight_loss' }, 55, 2026);
    expect(thin).toEqual(calorieTarget(adult, 55, 2026));
  });
});

describe('macro targets', () => {
  it('adds up to the calories', () => {
    const macros = macroTargets(2400, 80, 'bodybuilding');
    expect(macros).toEqual({ proteinG: 144, carbsG: 276, fatG: 80 });
    expect(macros.proteinG * 4 + macros.carbsG * 4 + macros.fatG * 9).toBeCloseTo(2400, -1);
  });
  it('caps protein and copes without a weight', () => {
    expect(macroTargets(1600, 150, 'weight_loss').proteinG).toBe(140);
    expect(macroTargets(2000, null, null).proteinG).toBe(100);
  });
});
