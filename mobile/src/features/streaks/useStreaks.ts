import { useCallback } from 'react';
import { localDay } from '@/lib/dates';
import type { Database } from '@/lib/db/database';
import { useMe } from '../auth/AuthProvider';
import { setHabitDone } from '../habit/habitLog';
import { useSyncContext } from '../sync/SyncProvider';
import { useWorkoutQuery } from '../workouts/useWorkoutQuery';
import { readStreaks } from './streakReads';

export function useStreaks() {
  const { db, engine } = useSyncContext();
  const { me } = useMe();
  const daysPerWeek = me?.profile.daysPerWeek ?? null;
  const today = localDay(new Date());
  const load = useCallback(
    (database: Database, user: string) => readStreaks(database, user, today, daysPerWeek),
    [daysPerWeek, today],
  );
  const query = useWorkoutQuery(`streaks:${today}:${daysPerWeek}`, load);
  return {
    data: query.data,
    error: query.error,
    retry: query.retry,
    async tickHabit(exerciseId: string, done: boolean) {
      if (!query.userId || !query.data) return;
      const { habitIds } = query.data;
      await setHabitDone(db, query.userId, today, habitIds, exerciseId, done, new Date());
      void engine.noteLocalChange();
      await query.refresh();
    },
  };
}
export type StreaksState = ReturnType<typeof useStreaks>;
