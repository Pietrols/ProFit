import type { PgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import {
  customExercises,
  dailyHabit,
  exerciseFavourites,
  habitLogs,
  planDays,
  planExercises,
  plans,
  setLogs,
  sessionItems,
  weightEntries,
  workoutSessions,
} from '../db/schema.js';
import { sessionItemRecord, workoutSetRecord } from './workoutStructure.js';
import {
  calendarDate,
  exerciseId,
  exerciseTargetFields,
  name,
  syncFields,
  targetWeightKg,
} from './wireFields.js';
import { workoutSessionRecord, workoutSnapshot } from './workoutSchemas.js';
export { setLogRecord, workoutSessionRecord, workoutSnapshot } from './workoutSchemas.js';
export { LOG_FIELDS } from './wireFields.js';

// The tables phones sync, and how each record looks on the wire. Adding a synced feature later means
// adding one entry here: a table with the sync columns, a Zod schema, and the two mappings.
// Mirrored on the phone in mobile/src/features/sync/collections.ts.

// The exercise vocabulary. Matches mobile/src/features/exercises/types.ts.
export const CATEGORIES = [
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
  'plyometrics',
  'cardio',
  'stretching',
] as const;
export const EQUIPMENT = [
  'body only',
  'barbell',
  'dumbbell',
  'kettlebells',
  'cable',
  'machine',
  'bands',
  'e-z curl bar',
  'medicine ball',
  'exercise ball',
  'foam roll',
  'other',
] as const;
export const MUSCLES = [
  'chest',
  'shoulders',
  'triceps',
  'biceps',
  'forearms',
  'lats',
  'middle back',
  'lower back',
  'traps',
  'neck',
  'abdominals',
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'abductors',
] as const;
export const TRACKING = ['weight_reps', 'reps', 'time', 'distance_time'] as const;

export const weightRecord = z.strictObject({
  ...syncFields,
  date: calendarDate,
  weightKg: z.number().min(20).max(400),
  note: z.string().trim().max(200).nullable(),
});

export const customExerciseRecord = z.strictObject({
  ...syncFields,
  name: z.string().trim().min(1).max(80),
  category: z.enum(CATEGORIES),
  equipment: z.enum(EQUIPMENT).nullable(),
  primaryMuscles: z.array(z.enum(MUSCLES)).min(1).max(4),
  secondaryMuscles: z.array(z.enum(MUSCLES)).max(6),
  tracking: z.enum(TRACKING),
  instructions: z.string().trim().max(2000).nullable(),
  photoId: z.uuid().nullable(),
});

// Built-in ids are dataset slugs (letters, digits, - and _); custom ones are UUIDs.
export const favouriteRecord = z.strictObject({
  ...syncFields,
  exerciseId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/, 'must be an exercise id'),
});

const position = z.number().int().min(0).max(10000);
export const planRecord = z.strictObject({
  ...syncFields,
  name,
  shape: z.enum(['cycle', 'weekly']),
  difficulty: z.enum(['gentle', 'standard', 'hard']),
  active: z.boolean(),
});
export const planDayRecord = z.strictObject({
  ...syncFields,
  planId: z.uuid(),
  position,
  weekday: z.number().int().min(1).max(7).nullable(),
  name,
  restDay: z.boolean(),
});
const reps = z.number().int().min(1).max(1000).nullable();
export const progressionRule = z
  .strictObject({
    rule: z.enum(['weight', 'range', 'time']),
    step: z.number().min(0).max(600), // kg for load, seconds for time
    repMin: reps,
    repMax: reps,
  })
  .refine(
    (p) =>
      p.rule === 'range'
        ? p.repMin !== null && p.repMax !== null && p.repMin < p.repMax
        : p.step > 0 && p.repMin === null && p.repMax === null,
    'a range needs a lower and upper rep count, other rules need a step',
  );
export const planExerciseRecord = z.strictObject({
  ...syncFields,
  dayId: z.uuid(),
  exerciseId,
  position,
  ...exerciseTargetFields,
  targetWeightKg: targetWeightKg.default(null),
  progression: progressionRule.nullable().default(null),
});
export const habitLogRecord = z.strictObject({
  ...syncFields,
  date: calendarDate,
  targetIds: z.array(exerciseId).min(1).max(100),
  doneIds: z.array(exerciseId).max(100),
});
export const habitRecord = z.strictObject({
  ...syncFields,
  exerciseIds: z.array(exerciseId).max(100),
});

export type WeightRecord = z.infer<typeof weightRecord>;
export type CustomExerciseRecord = z.infer<typeof customExerciseRecord>;
export type FavouriteRecord = z.infer<typeof favouriteRecord>;

type SyncRow = { id: string; updatedAt: Date; deletedAt: Date | null };

export type CollectionSpec<R, Row extends SyncRow> = {
  table: PgTable;
  schema: z.ZodType<R>;
  // Wire record -> table columns (without the sync columns, which the service fills in).
  toRow: (record: R) => Record<string, unknown>;
  // Table row -> wire record.
  toWire: (row: Row) => R;
};

const syncWire = (row: SyncRow) => ({
  id: row.id,
  updatedAt: row.updatedAt.toISOString(),
  deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
});

function define<R, Row extends SyncRow>(spec: CollectionSpec<R, Row>) {
  return spec;
}

export const collections = {
  workout_sessions: define({
    table: workoutSessions,
    schema: workoutSessionRecord,
    toRow: (r) => ({
      planId: r.planId,
      dayId: r.dayId,
      localDate: r.localDate,
      startedAt: new Date(r.startedAt),
      endedAt: r.endedAt ? new Date(r.endedAt) : null,
      status: r.status,
      notes: r.notes,
      easierToday: r.easierToday,
      snapshot: r.snapshot,
    }),
    toWire: (row: typeof workoutSessions.$inferSelect) => ({
      ...syncWire(row),
      planId: row.planId,
      dayId: row.dayId,
      localDate: row.localDate,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt?.toISOString() ?? null,
      status: row.status as z.infer<typeof workoutSessionRecord>['status'],
      notes: row.notes,
      easierToday: row.easierToday,
      snapshot: row.snapshot as z.infer<typeof workoutSnapshot>,
    }),
  }),
  set_logs: define({
    table: setLogs,
    schema: workoutSetRecord,
    toRow: (r) => ({
      sessionId: r.sessionId,
      exercisePosition: r.exercisePosition,
      setIndex: r.setIndex,
      loggedAt: new Date(r.loggedAt),
      logFields: r.logFields,
      values: r.values,
      itemId: r.itemId ?? null,
      side: r.side ?? null,
      targetsAtPerformance: r.targetsAtPerformance ?? null,
    }),
    toWire: (row: typeof setLogs.$inferSelect) =>
      workoutSetRecord.parse({
        ...syncWire(row),
        sessionId: row.sessionId,
        exercisePosition: row.exercisePosition,
        setIndex: row.setIndex,
        loggedAt: row.loggedAt.toISOString(),
        logFields: row.logFields,
        values: row.values,
        itemId: row.itemId,
        side: row.side,
        targetsAtPerformance: row.targetsAtPerformance,
      }),
  }),
  session_items: define({
    table: sessionItems,
    schema: sessionItemRecord,
    toRow: (r) => ({
      sessionId: r.sessionId,
      origin: r.origin,
      originalPosition: r.originalPosition,
      replacesItemId: r.replacesItemId,
      position: r.position,
      state: r.state,
      reason: r.reason,
      exercise: r.exercise,
    }),
    toWire: (row: typeof sessionItems.$inferSelect) => ({
      ...syncWire(row),
      sessionId: row.sessionId,
      origin: row.origin as z.infer<typeof sessionItemRecord>['origin'],
      originalPosition: row.originalPosition,
      replacesItemId: row.replacesItemId,
      position: row.position,
      state: row.state as z.infer<typeof sessionItemRecord>['state'],
      reason: row.reason,
      exercise: row.exercise as z.infer<typeof workoutSnapshot>['exercises'][number],
    }),
  }),
  plans: define({
    table: plans,
    schema: planRecord,
    toRow: (r) => ({ name: r.name, shape: r.shape, difficulty: r.difficulty, active: r.active }),
    toWire: (row: typeof plans.$inferSelect) => ({
      ...syncWire(row),
      name: row.name as z.infer<typeof planRecord>['name'],
      shape: row.shape as z.infer<typeof planRecord>['shape'],
      difficulty: row.difficulty as z.infer<typeof planRecord>['difficulty'],
      active: row.active as z.infer<typeof planRecord>['active'],
    }),
  }),
  plan_days: define({
    table: planDays,
    schema: planDayRecord,
    toRow: (r) => ({
      planId: r.planId,
      position: r.position,
      weekday: r.weekday,
      name: r.name,
      restDay: r.restDay,
    }),
    toWire: (row: typeof planDays.$inferSelect) => ({
      ...syncWire(row),
      planId: row.planId as z.infer<typeof planDayRecord>['planId'],
      position: row.position as z.infer<typeof planDayRecord>['position'],
      weekday: row.weekday as z.infer<typeof planDayRecord>['weekday'],
      name: row.name as z.infer<typeof planDayRecord>['name'],
      restDay: row.restDay as z.infer<typeof planDayRecord>['restDay'],
    }),
  }),
  plan_exercises: define({
    table: planExercises,
    schema: planExerciseRecord,
    toRow: (r) => ({
      dayId: r.dayId,
      exerciseId: r.exerciseId,
      position: r.position,
      sets: r.sets,
      targetReps: r.targetReps,
      targetTimeSeconds: r.targetTimeSeconds,
      targetDistanceMetres: r.targetDistanceMetres,
      restSeconds: r.restSeconds,
      logFields: r.logFields,
      targetWeightKg: r.targetWeightKg,
      progression: r.progression,
    }),
    toWire: (row: typeof planExercises.$inferSelect) => ({
      ...syncWire(row),
      dayId: row.dayId as z.infer<typeof planExerciseRecord>['dayId'],
      exerciseId: row.exerciseId as z.infer<typeof planExerciseRecord>['exerciseId'],
      position: row.position as z.infer<typeof planExerciseRecord>['position'],
      sets: row.sets as z.infer<typeof planExerciseRecord>['sets'],
      targetReps: row.targetReps as z.infer<typeof planExerciseRecord>['targetReps'],
      targetTimeSeconds: row.targetTimeSeconds as z.infer<
        typeof planExerciseRecord
      >['targetTimeSeconds'],
      targetDistanceMetres: row.targetDistanceMetres as z.infer<
        typeof planExerciseRecord
      >['targetDistanceMetres'],
      restSeconds: row.restSeconds as z.infer<typeof planExerciseRecord>['restSeconds'],
      logFields: row.logFields as z.infer<typeof planExerciseRecord>['logFields'],
      targetWeightKg: row.targetWeightKg,
      progression: row.progression as z.infer<typeof planExerciseRecord>['progression'],
    }),
  }),
  habit_logs: define({
    table: habitLogs,
    schema: habitLogRecord,
    toRow: (r) => ({ date: r.date, targetIds: r.targetIds, doneIds: r.doneIds }),
    toWire: (row: typeof habitLogs.$inferSelect) => ({
      ...syncWire(row),
      date: row.date,
      targetIds: row.targetIds,
      doneIds: row.doneIds,
    }),
  }),
  daily_habit: define({
    table: dailyHabit,
    schema: habitRecord,
    toRow: (r) => ({ exerciseIds: r.exerciseIds }),
    toWire: (row: typeof dailyHabit.$inferSelect) => ({
      ...syncWire(row),
      exerciseIds: row.exerciseIds as z.infer<typeof habitRecord>['exerciseIds'],
    }),
  }),
  weight_entries: define({
    table: weightEntries,
    schema: weightRecord,
    toRow: (r) => ({ date: r.date, weightKg: r.weightKg, note: r.note || null }),
    toWire: (row: typeof weightEntries.$inferSelect) => ({
      ...syncWire(row),
      date: row.date,
      weightKg: row.weightKg,
      note: row.note,
    }),
  }),
  custom_exercises: define({
    table: customExercises,
    schema: customExerciseRecord,
    toRow: (r) => ({
      name: r.name,
      category: r.category,
      equipment: r.equipment,
      primaryMuscles: r.primaryMuscles,
      secondaryMuscles: r.secondaryMuscles,
      tracking: r.tracking,
      instructions: r.instructions || null,
      photoId: r.photoId,
    }),
    toWire: (row: typeof customExercises.$inferSelect) => ({
      ...syncWire(row),
      name: row.name,
      category: row.category as CustomExerciseRecord['category'],
      equipment: row.equipment as CustomExerciseRecord['equipment'],
      primaryMuscles: row.primaryMuscles as CustomExerciseRecord['primaryMuscles'],
      secondaryMuscles: row.secondaryMuscles as CustomExerciseRecord['secondaryMuscles'],
      tracking: row.tracking as CustomExerciseRecord['tracking'],
      instructions: row.instructions,
      photoId: row.photoId,
    }),
  }),
  exercise_favourites: define({
    table: exerciseFavourites,
    schema: favouriteRecord,
    toRow: (r) => ({ exerciseId: r.exerciseId }),
    toWire: (row: typeof exerciseFavourites.$inferSelect) => ({
      ...syncWire(row),
      exerciseId: row.exerciseId,
    }),
  }),
};

export type CollectionName = keyof typeof collections;
export const COLLECTION_NAMES = Object.keys(collections) as CollectionName[];
