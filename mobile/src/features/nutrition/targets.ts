import type { Goal, Profile } from '../profile/types';

// Daily calories and macros from the profile. The formula, factors and limits are in D64 and D65.

export const MINIMUM_CALORIES = 1200;
const ADULT = 18;
const HEALTHY_BMI_FROM = 18.5;

export type TargetProfile = Pick<
  Profile,
  'goal' | 'birthYear' | 'sex' | 'heightCm' | 'daysPerWeek' | 'calorieTarget'
>;
export type MissingDetail = 'birth year' | 'height' | 'weight';
export type CalorieTarget =
  | { kind: 'target'; kcal: number; source: 'manual' | 'calculated'; explanation: string }
  | { kind: 'missing'; missing: MissingDetail[] }
  | { kind: 'underage' };

const ACTIVITY: { upTo: number; factor: number }[] = [
  { upTo: 2, factor: 1.375 },
  { upTo: 5, factor: 1.55 },
  { upTo: 7, factor: 1.725 },
];
// The least active factor when the training days are unknown, so a guess never adds food.
export const activityFactor = (daysPerWeek: number | null) =>
  ACTIVITY.find(({ upTo }) => (daysPerWeek ?? 1) <= upTo)!.factor;

const GOAL_FACTOR: Record<Goal, number> = {
  weight_loss: 0.85,
  bodybuilding: 1.1,
  calisthenics: 1,
  athlete: 1,
  powerlifting: 1.05,
  general_fitness: 1,
};
const GOAL_WORDS: Partial<Record<Goal, string>> = {
  weight_loss: '15 percent less to lose weight steadily',
  bodybuilding: '10 percent more to build muscle',
  powerlifting: '5 percent more to build strength',
};

export function calorieTarget(
  profile: TargetProfile,
  weightKg: number | null,
  year: number,
): CalorieTarget {
  const { birthYear, heightCm, calorieTarget: manual } = profile;
  const age = birthYear === null ? null : year - birthYear;
  // Growing bodies need more than an adult formula says, so no number is set or judged.
  if (age !== null && age < ADULT) return { kind: 'underage' };
  if (manual !== null)
    return { kind: 'target', kcal: manual, source: 'manual', explanation: 'Set by you.' };
  const missing: MissingDetail[] = [];
  if (age === null) missing.push('birth year');
  if (heightCm === null) missing.push('height');
  if (weightKg === null) missing.push('weight');
  if (age === null || heightCm === null || weightKg === null) return { kind: 'missing', missing };

  const resting = restingCalories(weightKg, heightCm, age, profile.sex);
  const maintenance = resting * activityFactor(profile.daysPerWeek);
  const goal = profile.goal ?? 'general_fitness';
  const underweight = weightKg / (heightCm / 100) ** 2 < HEALTHY_BMI_FROM;
  const factor = underweight ? Math.max(1, GOAL_FACTOR[goal]) : GOAL_FACTOR[goal];
  const kcal = Math.max(MINIMUM_CALORIES, Math.round((maintenance * factor) / 10) * 10);
  const adjustment = factor === GOAL_FACTOR[goal] ? GOAL_WORDS[goal] : undefined;
  return {
    kind: 'target',
    kcal,
    source: 'calculated',
    explanation: `About ${Math.round(maintenance / 10) * 10} kcal keeps your weight steady${
      adjustment ? `, then ${adjustment}` : ''
    }.`,
  };
}

// Mifflin-St Jeor. With no sex given it uses the midpoint of the two published constants.
export function restingCalories(
  weightKg: number,
  heightCm: number,
  age: number,
  sex: Profile['sex'],
): number {
  const constant = sex === 'male' ? 5 : sex === 'female' ? -161 : -78;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + constant;
}

export type MacroTargets = { proteinG: number; carbsG: number; fatG: number };
const PROTEIN_PER_KG: Record<Goal, number> = {
  weight_loss: 1.8,
  bodybuilding: 1.8,
  calisthenics: 1.6,
  athlete: 1.6,
  powerlifting: 1.8,
  general_fitness: 1.4,
};

export function macroTargets(kcal: number, weightKg: number | null, goal: Goal | null) {
  // Protein is capped at 35 percent of calories, so a heavy person on a low target keeps carbs.
  const cap = (kcal * 0.35) / 4;
  const wanted =
    weightKg === null ? (kcal * 0.2) / 4 : weightKg * PROTEIN_PER_KG[goal ?? 'general_fitness'];
  const proteinG = Math.round(Math.min(cap, wanted));
  const fatG = Math.round((kcal * 0.3) / 9);
  const carbsG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
  return { proteinG, carbsG, fatG } satisfies MacroTargets;
}
