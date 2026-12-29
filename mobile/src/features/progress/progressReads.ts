import type { Database } from '../../lib/db/database';
import { listDayNutrition, type DayNutrition } from '../nutrition/foods';
import { refreshHistoryIndex } from '../workouts/historyIndex';
import type { DayValue } from './series';

export type StrengthMetric = 'oneRepMax' | 'reps' | 'time';
export type TrainedExercise = { exerciseId: string; sessions: number; metric: StrengthMetric };
export type ProgressData = {
  weight: DayValue[];
  volume: DayValue[];
  workouts: DayValue[];
  nutrition: DayNutrition[];
  exercises: TrainedExercise[];
};

// Left and right reps are both work done, so volume counts each side (D58).
const TOTAL_REPS = `CASE WHEN json_extract(h.log_json, '$.values.repsLeft') IS NULL THEN h.reps
  ELSE json_extract(h.log_json, '$.values.repsLeft') + json_extract(h.log_json, '$.values.repsRight') END`;
const COMPLETED = `s.user_id = ? AND s.status = 'completed' AND s.deleted_at IS NULL
  AND s.local_date BETWEEN ? AND ?`;

export async function readProgress(
  db: Database,
  userId: string,
  from: string,
  to: string,
): Promise<ProgressData> {
  await refreshHistoryIndex(db, userId);
  const params = [userId, from, to];
  const [weight, volume, workouts, nutrition, exercises] = await Promise.all([
    db.all<DayValue>(
      `SELECT date, weight_kg AS value FROM weight_entries
       WHERE user_id = ? AND deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date`,
      params,
    ),
    db.all<DayValue>(
      `SELECT s.local_date AS date, SUM(h.weight * ${TOTAL_REPS}) AS value
       FROM workout_history_index h JOIN workout_sessions s ON s.id = h.session_id AND s.user_id = h.user_id
       WHERE ${COMPLETED} AND h.weight > 0 AND h.reps > 0 GROUP BY s.local_date`,
      params,
    ),
    db.all<DayValue>(
      `SELECT s.local_date AS date, 1 AS value FROM workout_sessions s
       WHERE ${COMPLETED} AND json_extract(s.snapshot, '$.restDay') = 0 GROUP BY s.local_date`,
      params,
    ),
    listDayNutrition(db, userId, from, to),
    // All time, so an exercise stays selectable when it was not trained in this range.
    db.all<TrainedExercise>(
      `SELECT exercise_id AS exerciseId, COUNT(DISTINCT session_id) AS sessions,
         CASE WHEN MAX(one_rep_max) > 0 THEN 'oneRepMax' WHEN MAX(reps) > 0 THEN 'reps' ELSE 'time' END AS metric
       FROM workout_history_index WHERE user_id = ? AND (reps > 0 OR time > 0)
       GROUP BY exercise_id ORDER BY sessions DESC, MAX(logged_ms) DESC, exercise_id LIMIT 60`,
      [userId],
    ),
  ]);
  return { weight, volume, workouts, nutrition, exercises };
}

const METRIC_COLUMN: Record<StrengthMetric, string> = {
  oneRepMax: 'h.one_rep_max',
  reps: 'h.reps',
  time: 'h.time',
};

// The best result of each day for one exercise.
export async function readStrength(
  db: Database,
  userId: string,
  exerciseId: string,
  metric: StrengthMetric,
  from: string,
  to: string,
): Promise<DayValue[]> {
  await refreshHistoryIndex(db, userId);
  const column = METRIC_COLUMN[metric];
  return db.all<DayValue>(
    `SELECT s.local_date AS date, MAX(${column}) AS value
     FROM workout_history_index h JOIN workout_sessions s ON s.id = h.session_id AND s.user_id = h.user_id
     WHERE ${COMPLETED} AND h.exercise_id = ? AND ${column} > 0 GROUP BY s.local_date ORDER BY s.local_date`,
    [userId, from, to, exerciseId],
  );
}

export type Best = {
  exerciseId: string;
  date: string;
  weight: number;
  reps: number;
  oneRepMax: number;
};

// Personal bests set inside the range. A first session is a starting point, not a record, so the
// exercise needs an earlier result that this one beat.
export async function readBests(
  db: Database,
  userId: string,
  from: string,
  to: string,
): Promise<Best[]> {
  await refreshHistoryIndex(db, userId);
  return db.all<Best>(
    `WITH best AS (
       SELECT exercise_id, MAX(one_rep_max) AS top FROM workout_history_index
       WHERE user_id = ? AND one_rep_max > 0 GROUP BY exercise_id
     ), first_time AS (
       SELECT h.*, ROW_NUMBER() OVER (PARTITION BY h.exercise_id ORDER BY h.logged_ms, h.id) AS n
       FROM workout_history_index h JOIN best b ON b.exercise_id = h.exercise_id AND b.top = h.one_rep_max
       WHERE h.user_id = ?
     )
     SELECT f.exercise_id AS exerciseId, s.local_date AS date, f.weight, f.reps, f.one_rep_max AS oneRepMax
     FROM first_time f JOIN workout_sessions s ON s.id = f.session_id AND s.user_id = f.user_id
     WHERE f.n = 1 AND s.local_date BETWEEN ? AND ? AND EXISTS (
       SELECT 1 FROM workout_history_index e WHERE e.user_id = f.user_id AND e.exercise_id = f.exercise_id
         AND e.session_id <> f.session_id AND e.logged_ms < f.logged_ms AND e.one_rep_max > 0)
     ORDER BY f.logged_ms DESC, f.id LIMIT 10`,
    [userId, userId, from, to],
  );
}

export async function countWorkouts(db: Database, userId: string): Promise<number> {
  const row = await db.first<{ count: number }>(
    `SELECT COUNT(*) AS count FROM workout_sessions WHERE user_id = ? AND status = 'completed'
     AND deleted_at IS NULL AND json_extract(snapshot, '$.restDay') = 0`,
    [userId],
  );
  return row?.count ?? 0;
}
