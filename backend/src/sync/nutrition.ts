import { z } from 'zod';
import { mealEntries, usualFoods, waterDays } from '../db/schema.js';
import { define, syncWire } from './define.js';
import { calendarDate, isoTime, name, syncFields } from './wireFields.js';

// Mirrored in mobile/src/features/nutrition/model.ts.
export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const FOOD_SOURCES = ['manual', 'usual', 'estimate'] as const;

const grams = z.number().min(0).max(2000).nullable();
const nutrients = {
  kcal: z.number().min(0).max(10000),
  proteinG: grams,
  carbsG: grams,
  fatG: grams,
  fibreG: grams,
  sodiumMg: z.number().min(0).max(100000).nullable(),
};
const serving = z.string().trim().min(1).max(40);

export const usualFoodRecord = z.strictObject({ ...syncFields, name, serving, ...nutrients });
export const mealEntryRecord = z.strictObject({
  ...syncFields,
  date: calendarDate,
  meal: z.enum(MEALS),
  name,
  serving,
  quantity: z.number().gt(0).max(100),
  ...nutrients,
  usualFoodId: z.uuid().nullable(),
  source: z.enum(FOOD_SOURCES),
  loggedAt: isoTime,
});
export const waterDayRecord = z.strictObject({
  ...syncFields,
  date: calendarDate,
  millilitres: z.number().int().min(0).max(20000),
});

type Nutrients = { [K in keyof typeof nutrients]: z.infer<(typeof nutrients)[K]> };
const pickNutrients = (from: Nutrients): Nutrients => ({
  kcal: from.kcal,
  proteinG: from.proteinG,
  carbsG: from.carbsG,
  fatG: from.fatG,
  fibreG: from.fibreG,
  sodiumMg: from.sodiumMg,
});

export const nutritionCollections = {
  usual_foods: define({
    table: usualFoods,
    schema: usualFoodRecord,
    toRow: (r) => ({ name: r.name, serving: r.serving, ...pickNutrients(r) }),
    toWire: (row: typeof usualFoods.$inferSelect) => ({
      ...syncWire(row),
      name: row.name,
      serving: row.serving,
      ...pickNutrients(row),
    }),
  }),
  meal_entries: define({
    table: mealEntries,
    schema: mealEntryRecord,
    toRow: (r) => ({
      date: r.date,
      meal: r.meal,
      name: r.name,
      serving: r.serving,
      quantity: r.quantity,
      ...pickNutrients(r),
      usualFoodId: r.usualFoodId,
      source: r.source,
      loggedAt: new Date(r.loggedAt),
    }),
    toWire: (row: typeof mealEntries.$inferSelect) => ({
      ...syncWire(row),
      date: row.date,
      meal: row.meal as (typeof MEALS)[number],
      name: row.name,
      serving: row.serving,
      quantity: row.quantity,
      ...pickNutrients(row),
      usualFoodId: row.usualFoodId,
      source: row.source as (typeof FOOD_SOURCES)[number],
      loggedAt: row.loggedAt.toISOString(),
    }),
  }),
  water_days: define({
    table: waterDays,
    schema: waterDayRecord,
    toRow: (r) => ({ date: r.date, millilitres: r.millilitres }),
    toWire: (row: typeof waterDays.$inferSelect) => ({
      ...syncWire(row),
      date: row.date,
      millilitres: row.millilitres,
    }),
  }),
};
