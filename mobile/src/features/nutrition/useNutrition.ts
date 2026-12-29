import { useCallback } from 'react';
import { addDays, localDay } from '@/lib/dates';
import type { Database } from '@/lib/db/database';
import { useMe } from '../auth/AuthProvider';
import { useSyncContext } from '../sync/SyncProvider';
import { listWeights } from '../weight/weightLog';
import { useWorkoutQuery } from '../workouts/useWorkoutQuery';
import * as store from './foods';
import type { EntryInput, FoodInput, MealEntry } from './model';
import { calorieTarget, macroTargets, type CalorieTarget } from './targets';

const USUAL_WINDOW_DAYS = 60;

export function useNutritionProfile() {
  const { me } = useMe();
  const profile = me?.profile ?? null;
  const year = new Date().getFullYear();
  return {
    profile,
    depth: profile?.nutritionDepth ?? 'simple',
    targetFor(weightKg: number | null): CalorieTarget | null {
      return profile ? calorieTarget(profile, weightKg, year) : null;
    },
    macrosFor(target: CalorieTarget | null, weightKg: number | null) {
      return target?.kind === 'target'
        ? macroTargets(target.kcal, weightKg, profile?.goal ?? null)
        : null;
    },
  };
}

function useNutritionWrites(userId: string | null, refresh: () => Promise<boolean>) {
  const { db, engine } = useSyncContext();
  async function write<T>(action: (user: string, now: Date) => Promise<T>): Promise<T> {
    if (!userId) throw new Error('Sign in to log food.');
    const result = await action(userId, new Date());
    void engine.noteLocalChange();
    await refresh();
    return result;
  }
  return {
    saveEntry: (entry: EntryInput, existing?: MealEntry) =>
      write((user, now) => store.saveEntry(db, user, entry, now, existing)),
    deleteEntry: (id: string) => write((user, now) => store.deleteEntry(db, user, id, now)),
    saveUsual: (food: FoodInput, id?: string) =>
      write((user, now) => store.saveUsualFood(db, user, food, now, id)),
    deleteUsual: (id: string) => write((user, now) => store.deleteUsualFood(db, user, id, now)),
    copyMeal: (entries: readonly MealEntry[], date: string) =>
      write((user, now) => store.copyMeal(db, user, entries, date, now)),
    addWater: (date: string, change: number) =>
      write((user, now) => store.addWater(db, user, date, change, now)),
  };
}

export function useNutritionDay(date: string) {
  const load = useCallback(
    async (db: Database, user: string) => {
      const [entries, before, water, weights] = await Promise.all([
        store.listEntries(db, user, date),
        store.listEntries(db, user, addDays(date, -1)),
        store.readWater(db, user, date),
        listWeights(db, user, 1),
      ]);
      return { entries, before, water, weightKg: weights[0]?.weightKg ?? null };
    },
    [date],
  );
  const query = useWorkoutQuery(`nutrition:${date}`, load);
  return { ...query, ...useNutritionWrites(query.userId, query.refresh) };
}

export function useUsualFoods() {
  const load = useCallback(
    (db: Database, user: string) =>
      store.listUsualFoods(db, user, addDays(localDay(new Date()), -USUAL_WINDOW_DAYS)),
    [],
  );
  const query = useWorkoutQuery('usual-foods', load);
  return { ...query, ...useNutritionWrites(query.userId, query.refresh) };
}

export function useNutritionRange(from: string, to: string) {
  const load = useCallback(
    async (db: Database, user: string) => {
      const [days, weights] = await Promise.all([
        store.listDayNutrition(db, user, from, to),
        listWeights(db, user, 1),
      ]);
      return { days, weightKg: weights[0]?.weightKg ?? null };
    },
    [from, to],
  );
  return useWorkoutQuery(`nutrition-range:${from}:${to}`, load);
}
