import { useCallback, useEffect, useState } from 'react';
import { localDay } from '@/lib/dates';
import type { Database } from '@/lib/db/database';
import { jsonSetting } from '@/lib/storage/jsonSetting';
import { kvStore } from '@/lib/storage/local';
import { useWorkoutQuery } from '../workouts/useWorkoutQuery';
import { readBests, readProgress, readStrength, type TrainedExercise } from './progressReads';
import { rangeDates, RANGES, type Range } from './series';

export const CHARTS = ['weight', 'strength', 'volume', 'workouts', 'food'] as const;
export type Chart = (typeof CHARTS)[number];
export type ProgressView = { range: Range; charts: Chart[]; exerciseId: string | null };
const DEFAULT_VIEW: ProgressView = { range: 'month', charts: [...CHARTS], exerciseId: null };

const isView = (value: unknown): value is ProgressView => {
  if (typeof value !== 'object' || value === null) return false;
  const { range, charts, exerciseId } = value as ProgressView;
  return (
    RANGES.some((option) => option.value === range) &&
    Array.isArray(charts) &&
    charts.every((chart) => CHARTS.includes(chart)) &&
    (exerciseId === null || typeof exerciseId === 'string')
  );
};
const viewSetting = jsonSetting(kvStore, 'profit.progress.view', DEFAULT_VIEW, isView);

export function useProgressView() {
  const [view, setView] = useState<ProgressView | null>(null);
  useEffect(() => {
    let current = true;
    void viewSetting.read().then(
      (value) => current && setView(value),
      () => current && setView(DEFAULT_VIEW),
    );
    return () => {
      current = false;
    };
  }, []);
  return {
    view,
    change(patch: Partial<ProgressView>) {
      const next = { ...(view ?? DEFAULT_VIEW), ...patch };
      setView(next);
      // Losing this choice costs one tap, so a failed save is not worth an error on screen.
      void viewSetting.write(next).catch(() => undefined);
    },
  };
}

export function useProgressData(range: Range) {
  const today = localDay(new Date());
  const load = useCallback(
    async (db: Database, user: string) => {
      const { from, to } = rangeDates(range, today);
      const data = await readProgress(db, user, from, to);
      return { ...data, bests: await readBests(db, user, from, to) };
    },
    [range, today],
  );
  return { today, ...useWorkoutQuery(`progress:${range}:${today}`, load) };
}

export function useStrength(exercise: TrainedExercise | null, range: Range) {
  const today = localDay(new Date());
  const id = exercise?.exerciseId ?? null;
  const metric = exercise?.metric ?? 'oneRepMax';
  const load = useCallback(
    (db: Database, user: string) => {
      const { from, to } = rangeDates(range, today);
      return id ? readStrength(db, user, id, metric, from, to) : Promise.resolve([]);
    },
    [id, metric, range, today],
  );
  return useWorkoutQuery(`strength:${id}:${metric}:${range}:${today}`, load, id !== null);
}
