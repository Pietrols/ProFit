// Frozen migration. Foods, meals and water; see docs/phases/PHASE_7.md.
const SYNC_COLUMNS = `
  updated_at TEXT NOT NULL, deleted_at TEXT, dirty INTEGER NOT NULL DEFAULT 0`;
// For one serving. NULL means unknown, which is not zero.
const NUTRIENTS = `
  kcal REAL NOT NULL, protein_g REAL, carbs_g REAL, fat_g REAL, fibre_g REAL, sodium_mg REAL,`;

export const NUTRITION_V10 = `
CREATE TABLE usual_foods (
  id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
  name TEXT NOT NULL, serving TEXT NOT NULL,${NUTRIENTS}${SYNC_COLUMNS}
);
CREATE INDEX usual_foods_user_dirty ON usual_foods (user_id, dirty);
CREATE TABLE meal_entries (
  id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
  date TEXT NOT NULL, meal TEXT NOT NULL, name TEXT NOT NULL, serving TEXT NOT NULL,
  quantity REAL NOT NULL,${NUTRIENTS}
  usual_food_id TEXT, source TEXT NOT NULL, logged_at TEXT NOT NULL,${SYNC_COLUMNS}
);
CREATE INDEX meal_entries_user_date ON meal_entries (user_id, date);
CREATE INDEX meal_entries_user_dirty ON meal_entries (user_id, dirty);
CREATE TABLE water_days (
  id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
  date TEXT NOT NULL, millilitres INTEGER NOT NULL,${SYNC_COLUMNS}
);
CREATE INDEX water_days_user_dirty ON water_days (user_id, dirty);
`;
