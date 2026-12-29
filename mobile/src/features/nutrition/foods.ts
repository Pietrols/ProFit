import type { Database, Sql, SqlValue } from '../../lib/db/database';
import { randomId } from '../../lib/randomId';
import { uuidv5 } from '../../lib/uuid';
import {
  MEALS,
  validateEntry,
  validateFood,
  type EntryInput,
  type FoodInput,
  type MealEntry,
  type UsualFood,
} from './model';

// Reading and writing foods, meals and water on the phone. Every write marks the row for sync.

const nutrientColumns = (table: string) =>
  `${table}.kcal, ${table}.protein_g AS proteinG, ${table}.carbs_g AS carbsG,
   ${table}.fat_g AS fatG, ${table}.fibre_g AS fibreG, ${table}.sodium_mg AS sodiumMg`;
const nutrientValues = (food: FoodInput) => ({
  kcal: food.kcal,
  protein_g: food.proteinG,
  carbs_g: food.carbsG,
  fat_g: food.fatG,
  fibre_g: food.fibreG,
  sodium_mg: food.sodiumMg,
});

async function save(
  db: Sql,
  table: 'usual_foods' | 'meal_entries',
  userId: string,
  id: string,
  values: Record<string, SqlValue>,
  now: Date,
) {
  const columns = Object.keys(values);
  const result = await db.run(
    `INSERT INTO ${table} (id, user_id, ${columns.join(', ')}, updated_at, deleted_at, dirty)
     VALUES (?, ?, ${columns.map(() => '?').join(', ')}, ?, NULL, 1)
     ON CONFLICT(id) DO UPDATE SET ${columns.map((c) => `${c} = excluded.${c}`).join(', ')},
       updated_at = excluded.updated_at, dirty = 1
     WHERE ${table}.user_id = excluded.user_id AND ${table}.deleted_at IS NULL`,
    [id, userId, ...Object.values(values), now.toISOString()],
  );
  if (!result.changes) throw new Error('This food is no longer available.');
}

async function remove(
  db: Sql,
  table: 'usual_foods' | 'meal_entries',
  userId: string,
  id: string,
  now: Date,
) {
  const at = now.toISOString();
  await db.run(
    `UPDATE ${table} SET deleted_at = ?, updated_at = ?, dirty = 1
     WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
    [at, at, id, userId],
  );
}

export async function saveUsualFood(
  db: Sql,
  userId: string,
  food: FoodInput,
  now: Date,
  id = randomId(),
): Promise<string> {
  const error = validateFood(food);
  if (error) throw new Error(error);
  const values = {
    name: food.name.trim(),
    serving: food.serving.trim(),
    ...nutrientValues(food),
  };
  await save(db, 'usual_foods', userId, id, values, now);
  return id;
}

export const deleteUsualFood = (db: Sql, userId: string, id: string, now: Date) =>
  remove(db, 'usual_foods', userId, id, now);

// Foods eaten most in the last weeks come first, so the usual breakfast is always on top.
export function listUsualFoods(db: Sql, userId: string, usedSince: string): Promise<UsualFood[]> {
  return db.all<UsualFood>(
    `SELECT f.id, f.name, f.serving, ${nutrientColumns('f')}
     FROM usual_foods f
     LEFT JOIN (SELECT usual_food_id, COUNT(*) AS uses FROM meal_entries
       WHERE user_id = ? AND deleted_at IS NULL AND date >= ? GROUP BY usual_food_id) u
       ON u.usual_food_id = f.id
     WHERE f.user_id = ? AND f.deleted_at IS NULL
     ORDER BY COALESCE(u.uses, 0) DESC, f.name COLLATE NOCASE, f.id`,
    [userId, usedSince, userId],
  );
}

export async function saveEntry(
  db: Sql,
  userId: string,
  entry: EntryInput,
  now: Date,
  existing?: Pick<MealEntry, 'id' | 'loggedAt'>,
): Promise<string> {
  const error = validateEntry(entry);
  if (error) throw new Error(error);
  const id = existing?.id ?? randomId();
  const values = {
    date: entry.date,
    meal: entry.meal,
    name: entry.name.trim(),
    serving: entry.serving.trim(),
    quantity: entry.quantity,
    ...nutrientValues(entry),
    usual_food_id: entry.usualFoodId,
    source: entry.source,
    logged_at: existing?.loggedAt ?? now.toISOString(),
  };
  await save(db, 'meal_entries', userId, id, values, now);
  return id;
}

export const deleteEntry = (db: Sql, userId: string, id: string, now: Date) =>
  remove(db, 'meal_entries', userId, id, now);

const ENTRY_COLUMNS = `id, date, meal, name, serving, quantity, ${nutrientColumns('meal_entries')},
  usual_food_id AS usualFoodId, source, logged_at AS loggedAt`;

export async function listEntries(db: Sql, userId: string, date: string): Promise<MealEntry[]> {
  const rows = await db.all<MealEntry>(
    `SELECT ${ENTRY_COLUMNS} FROM meal_entries
     WHERE user_id = ? AND date = ? AND deleted_at IS NULL ORDER BY logged_at, id`,
    [userId, date],
  );
  return rows.sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal));
}

export const getEntry = (db: Sql, userId: string, id: string) =>
  db.first<MealEntry>(
    `SELECT ${ENTRY_COLUMNS} FROM meal_entries WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
    [id, userId],
  );

export type DayNutrition = {
  date: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

// One row per logged day, for the calendar and charts. Both dates are included.
export function listDayNutrition(
  db: Sql,
  userId: string,
  from: string,
  to: string,
): Promise<DayNutrition[]> {
  return db.all<DayNutrition>(
    `SELECT date, SUM(kcal * quantity) AS kcal, SUM(COALESCE(protein_g, 0) * quantity) AS proteinG,
       SUM(COALESCE(carbs_g, 0) * quantity) AS carbsG, SUM(COALESCE(fat_g, 0) * quantity) AS fatG
     FROM meal_entries WHERE user_id = ? AND date BETWEEN ? AND ? AND deleted_at IS NULL
     GROUP BY date ORDER BY date`,
    [userId, from, to],
  );
}

// Copies a whole meal to another day, for people who eat the same breakfast most mornings.
export async function copyMeal(
  db: Database,
  userId: string,
  entries: readonly MealEntry[],
  date: string,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    for (const entry of entries) await saveEntry(tx, userId, { ...entry, date }, now);
  });
}

const WATER_NAMESPACE = 'c1a7e4d2-39b8-4f06-8a5d-7e2b9c0f6d13';
export const waterDayId = (userId: string, date: string) =>
  uuidv5(`${userId}/${date}`, WATER_NAMESPACE);

export async function readWater(db: Sql, userId: string, date: string): Promise<number> {
  const row = await db.first<{ millilitres: number }>(
    'SELECT millilitres FROM water_days WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
    [waterDayId(userId, date), userId],
  );
  return row?.millilitres ?? 0;
}

export async function addWater(
  db: Database,
  userId: string,
  date: string,
  change: number,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    const next = Math.round((await readWater(tx, userId, date)) + change);
    const millilitres = Math.min(20000, Math.max(0, next));
    await tx.run(
      `INSERT INTO water_days (id, user_id, date, millilitres, updated_at, deleted_at, dirty)
       VALUES (?, ?, ?, ?, ?, NULL, 1)
       ON CONFLICT(id) DO UPDATE SET millilitres = excluded.millilitres,
         updated_at = excluded.updated_at, deleted_at = NULL, dirty = 1
       WHERE water_days.user_id = excluded.user_id`,
      [waterDayId(userId, date), userId, date, millilitres, now.toISOString()],
    );
  });
}
