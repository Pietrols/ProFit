import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  customExercises,
  mealEntries,
  planDays,
  planExercises,
  plans,
  profiles,
  setLogs,
  weightEntries,
  workoutSessions,
  type Profile,
} from '../db/schema.js';
import { libraryExercise } from './library.js';

// What the coach may know about someone, gathered from their own synced records. Everything sent to
// the provider is built here and nowhere else, so this file is the list on the consent screen.

const WEEKS = 4;
const DAY_MS = 86_400_000;
const MAX_SESSIONS = 16;
const dayBefore = (now: Date, days: number) =>
  new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
const round = (value: number) => Math.round(value * 10) / 10;

export type CoachContext = Awaited<ReturnType<typeof readCoachContext>>;

export async function readCoachContext(db: Db, userId: string, now: Date) {
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  if (!profile) throw new Error('A signed-in user always has a profile.');
  const names = new Map(
    (
      await db
        .select({ id: customExercises.id, name: customExercises.name })
        .from(customExercises)
        .where(and(eq(customExercises.userId, userId), isNull(customExercises.deletedAt)))
    ).map((row) => [row.id, row.name]),
  );
  const nameOf = (id: string) => libraryExercise(id)?.name ?? names.get(id) ?? 'Own exercise';
  const plan = await readActivePlan(db, userId, nameOf);
  return {
    profile,
    age: profile.birthYear === null ? null : now.getUTCFullYear() - profile.birthYear,
    plan,
    workouts: await readWorkouts(db, userId, now),
    food: await readFood(db, userId, now),
    weight: await readWeight(db, userId, now),
  };
}

async function readActivePlan(db: Db, userId: string, nameOf: (id: string) => string) {
  const [plan] = await db
    .select()
    .from(plans)
    .where(and(eq(plans.userId, userId), eq(plans.active, true), isNull(plans.deletedAt)))
    .orderBy(desc(plans.updatedAt), plans.id)
    .limit(1);
  if (!plan) return null;
  const days = await db
    .select()
    .from(planDays)
    .where(
      and(eq(planDays.userId, userId), eq(planDays.planId, plan.id), isNull(planDays.deletedAt)),
    )
    .orderBy(planDays.position, planDays.id);
  const exercises = await db
    .select()
    .from(planExercises)
    .where(and(eq(planExercises.userId, userId), isNull(planExercises.deletedAt)))
    .orderBy(planExercises.position, planExercises.id);
  return {
    name: plan.name,
    shape: plan.shape,
    difficulty: plan.difficulty,
    days: days.map((day) => ({
      name: day.name,
      weekday: day.weekday,
      restDay: day.restDay,
      exercises: exercises
        .filter((exercise) => exercise.dayId === day.id && !day.restDay)
        .map((exercise) => ({
          id: exercise.id,
          exerciseId: exercise.exerciseId,
          name: nameOf(exercise.exerciseId),
          sets: exercise.sets,
          targetReps: exercise.targetReps,
          targetTimeSeconds: exercise.targetTimeSeconds,
          restSeconds: exercise.restSeconds,
        })),
    })),
  };
}

type Snapshot = {
  dayName: string;
  restDay: boolean;
  exercises: { name: string; sets: number; targetReps: number | null }[];
};

async function readWorkouts(db: Db, userId: string, now: Date) {
  const sessions = await db
    .select()
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.userId, userId),
        eq(workoutSessions.status, 'completed'),
        isNull(workoutSessions.deletedAt),
        gte(workoutSessions.localDate, dayBefore(now, WEEKS * 7)),
      ),
    )
    .orderBy(desc(workoutSessions.startedAt))
    .limit(MAX_SESSIONS);
  const logged = [];
  for (const session of sessions) {
    const snapshot = session.snapshot as Snapshot;
    if (snapshot.restDay) continue;
    const sets = await db
      .select({ position: setLogs.exercisePosition, values: setLogs.values })
      .from(setLogs)
      .where(
        and(
          eq(setLogs.userId, userId),
          eq(setLogs.sessionId, session.id),
          isNull(setLogs.deletedAt),
        ),
      )
      .orderBy(setLogs.exercisePosition, setLogs.setIndex);
    logged.push({
      date: session.localDate,
      day: snapshot.dayName,
      easier: session.easierToday,
      exercises: snapshot.exercises.map((exercise, position) => ({
        name: exercise.name,
        planned: `${exercise.sets} x ${exercise.targetReps ?? 'open'}`,
        // Notes are left out: people write private things there.
        done: sets.filter((set) => set.position === position).map((set) => setText(set.values)),
      })),
    });
  }
  return logged;
}

function setText(values: unknown): string {
  const set = values as { reps?: number; weight?: number; time?: number; RPE?: number };
  return [
    set.reps !== undefined ? `${set.reps} reps` : null,
    set.weight ? `${round(set.weight)} kg` : null,
    set.time !== undefined ? `${Math.round(set.time)} s` : null,
    set.RPE !== undefined ? `effort ${set.RPE}` : null,
  ]
    .filter(Boolean)
    .join(', ');
}

async function readFood(db: Db, userId: string, now: Date) {
  const days = await db
    .select({
      date: mealEntries.date,
      kcal: sql<number>`SUM(${mealEntries.kcal} * ${mealEntries.quantity})::float8`,
      protein: sql<number>`SUM(COALESCE(${mealEntries.proteinG}, 0) * ${mealEntries.quantity})::float8`,
    })
    .from(mealEntries)
    .where(
      and(
        eq(mealEntries.userId, userId),
        isNull(mealEntries.deletedAt),
        gte(mealEntries.date, dayBefore(now, 7)),
      ),
    )
    .groupBy(mealEntries.date);
  if (!days.length) return null;
  const mean = (pick: (day: (typeof days)[number]) => number) =>
    Math.round(days.reduce((sum, day) => sum + pick(day), 0) / days.length);
  return {
    daysLogged: days.length,
    averageKcal: mean((day) => day.kcal),
    averageProteinG: mean((day) => day.protein),
  };
}

async function readWeight(db: Db, userId: string, now: Date) {
  const rows = await db
    .select({ date: weightEntries.date, kg: weightEntries.weightKg })
    .from(weightEntries)
    .where(
      and(
        eq(weightEntries.userId, userId),
        isNull(weightEntries.deletedAt),
        gte(weightEntries.date, dayBefore(now, WEEKS * 7)),
      ),
    )
    .orderBy(weightEntries.date);
  const [first, last] = [rows[0], rows.at(-1)];
  return first && last
    ? { latestKg: round(last.kg), changeKg: round(last.kg - first.kg), since: first.date }
    : null;
}

// The one place that turns the context into text for the model.
export function describeContext(context: CoachContext): string {
  const { profile, age, plan, workouts, food, weight } = context;
  return JSON.stringify({
    person: {
      goal: profile.goal,
      experience: profile.experience,
      trainsAt: profile.trainingPlace,
      daysPerWeek: profile.daysPerWeek,
      age,
      limitsTheyWrote: profile.limitations,
      units: unitsOf(profile),
    },
    activePlan: plan,
    workoutsLast4Weeks: workouts,
    foodLast7Days: food,
    bodyWeight: weight,
  });
}
const unitsOf = (profile: Profile) => (profile.unitSystem === 'imperial' ? 'lb' : 'kg');
