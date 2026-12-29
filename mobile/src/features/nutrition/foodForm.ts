import { NUTRIENTS, type FoodInput, type NutrientKey } from './model';

// Text boxes for a food. An empty nutrient box means unknown; an empty calories box is an error.

export type FoodForm = { name: string; serving: string } & Record<NutrientKey, string>;

export const EMPTY_FOOD: FoodForm = {
  name: '',
  serving: '1 serving',
  kcal: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  fibreG: '',
  sodiumMg: '',
};

export function foodForm(food: FoodInput): FoodForm {
  const text = (value: number | null) =>
    value === null ? '' : String(Math.round(value * 10) / 10);
  return {
    name: food.name,
    serving: food.serving,
    ...(Object.fromEntries(NUTRIENTS.map(({ key }) => [key, text(food[key])])) as Record<
      NutrientKey,
      string
    >),
  };
}

export function readNumber(text: string): number {
  const value = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : Number.NaN;
}

// Boxes the user did not touch keep their exact stored value instead of the rounded one on screen.
export function readFood(form: FoodForm, original?: FoodInput): FoodInput {
  const before = original ? foodForm(original) : null;
  const read = (key: NutrientKey) => {
    if (before && original && form[key] === before[key]) return original[key];
    return form[key].trim() ? readNumber(form[key]) : null;
  };
  return {
    name: form.name.trim(),
    serving: form.serving.trim(),
    kcal: read('kcal') ?? Number.NaN,
    proteinG: read('proteinG'),
    carbsG: read('carbsG'),
    fatG: read('fatG'),
    fibreG: read('fibreG'),
    sodiumMg: read('sodiumMg'),
  };
}
