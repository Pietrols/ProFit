import type { NutritionDepth } from '../profile/types';

// Foods and meals as the app uses them. Limits mirror backend/src/sync/nutrition.ts.

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

// For one serving. null means unknown, which is not zero.
export type Nutrients = {
  kcal: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fibreG: number | null;
  sodiumMg: number | null;
};
export type NutrientKey = keyof Nutrients;
export type FoodInput = Nutrients & { name: string; serving: string };
export type UsualFood = FoodInput & { id: string };
export type FoodSource = 'manual' | 'usual' | 'estimate';
export type EntryInput = FoodInput & {
  date: string;
  meal: Meal;
  quantity: number;
  usualFoodId: string | null;
  source: FoodSource;
};
export type MealEntry = EntryInput & { id: string; loggedAt: string };

export const NUTRIENTS: { key: NutrientKey; label: string; unit: string; max: number }[] = [
  { key: 'kcal', label: 'Calories', unit: 'kcal', max: 10000 },
  { key: 'proteinG', label: 'Protein', unit: 'g', max: 2000 },
  { key: 'carbsG', label: 'Carbs', unit: 'g', max: 2000 },
  { key: 'fatG', label: 'Fat', unit: 'g', max: 2000 },
  { key: 'fibreG', label: 'Fibre', unit: 'g', max: 2000 },
  { key: 'sodiumMg', label: 'Sodium', unit: 'mg', max: 100000 },
];
const SHOWN: Record<NutritionDepth, number> = { simple: 1, standard: 4, detailed: 6 };
export const nutrientsFor = (depth: NutritionDepth) => NUTRIENTS.slice(0, SHOWN[depth]);

export function validateFood(food: FoodInput): string | null {
  const name = food.name.trim();
  if (!name || name.length > 80) return 'Give the food a name of up to 80 characters.';
  const serving = food.serving.trim();
  if (!serving || serving.length > 40)
    return 'Say what one serving is, like 1 plate or 100 g, in up to 40 characters.';
  for (const { key, label, max } of NUTRIENTS) {
    const value = food[key];
    if (value === null && key !== 'kcal') continue;
    if (value === null || !Number.isFinite(value) || value < 0 || value > max)
      return `${label} must be a number from 0 to ${max}.`;
  }
  return null;
}

export function validateEntry(entry: EntryInput): string | null {
  if (!MEALS.includes(entry.meal)) return 'Choose a meal.';
  if (!Number.isFinite(entry.quantity) || entry.quantity <= 0 || entry.quantity > 100)
    return 'The amount must be above 0 and up to 100 servings.';
  return validateFood(entry);
}
