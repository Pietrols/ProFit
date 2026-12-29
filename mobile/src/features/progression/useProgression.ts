import { useCallback, useEffect, useState } from 'react';
import type { Database } from '@/lib/db/database';
import { jsonSetting } from '@/lib/storage/jsonSetting';
import { kvStore } from '@/lib/storage/local';
import type { PlanExercise } from '../plans/types';
import { useSyncContext } from '../sync/SyncProvider';
import { useWorkoutQuery } from '../workouts/useWorkoutQuery';
import { acceptSuggestion, readDayProgress } from './exposures';
import type { Suggestion } from './progression';

// "Not now" hides one suggestion on this phone until the next session produces a new one.
type Dismissed = Record<string, string>; // plan exercise id -> session id
const dismissedSetting = (userId: string) =>
  jsonSetting<Dismissed>(
    kvStore,
    `profit.progression.dismissed.${userId}`,
    {},
    (value): value is Dismissed =>
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      Object.values(value).every((id) => typeof id === 'string'),
  );

export function useProgression(dayId: string | null) {
  const { db, engine } = useSyncContext();
  const load = useCallback(
    (database: Database, user: string) =>
      dayId ? readDayProgress(database, user, dayId) : Promise.resolve([]),
    [dayId],
  );
  const query = useWorkoutQuery(`progression:${dayId ?? 'none'}`, load, dayId !== null);
  const { userId } = query;
  const [dismissed, setDismissed] = useState<Dismissed | null>(null);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    void dismissedSetting(userId)
      .read()
      .then(
        (value) => current && setDismissed(value),
        () => current && setDismissed({}),
      );
    return () => {
      current = false;
    };
  }, [userId]);

  return {
    rows: query.data,
    dismissed,
    error: query.error,
    async accept(exercise: PlanExercise, suggestion: Suggestion) {
      if (!userId) throw new Error('Sign in to change your plan.');
      await acceptSuggestion(db, userId, exercise, suggestion, new Date());
      void engine.noteLocalChange();
      await query.refresh();
    },
    async dismiss(exercise: PlanExercise, suggestion: Suggestion) {
      if (!userId) return;
      const next = { ...dismissed, [exercise.id]: suggestion.sessionId };
      setDismissed(next);
      await dismissedSetting(userId).write(next);
    },
  };
}
