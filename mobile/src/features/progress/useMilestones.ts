import { useEffect, useState } from 'react';
import { jsonSetting } from '@/lib/storage/jsonSetting';
import { kvStore } from '@/lib/storage/local';
import type { StreaksState } from '../streaks/useStreaks';
import { useWorkoutQuery } from '../workouts/useWorkoutQuery';
import { markSeen, milestones, nextCelebration, type MilestoneState } from './milestones';
import { countWorkouts } from './progressReads';

type Seen = string[] | null; // null: this phone has never shown a celebration.
const seenSetting = (userId: string) =>
  jsonSetting<Seen>(
    kvStore,
    `profit.milestones.${userId}`,
    null,
    (value): value is Seen =>
      value === null || (Array.isArray(value) && value.every((key) => typeof key === 'string')),
  );

export function useMilestones(streaks: StreaksState) {
  const query = useWorkoutQuery('workout-count', countWorkouts);
  const { userId } = query;
  const [stored, setStored] = useState<{ user: string; seen: Seen } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    void seenSetting(userId)
      .read()
      .then((seen) => current && setStored({ user: userId, seen }));
    return () => {
      current = false;
    };
  }, [userId]);
  const ready = stored !== null && stored.user === userId && query.data !== null && streaks.data;
  const state: MilestoneState | null = ready
    ? {
        workouts: query.data!,
        streak: streaks.data!.training.count,
        habit: streaks.data!.habit.count,
      }
    : null;
  const seen = ready ? stored.seen : null;
  const celebration = state ? nextCelebration(state, seen) : null;

  const acknowledge = async () => {
    if (!userId || !state) return;
    const next = markSeen(state, seen);
    setStored({ user: userId, seen: next });
    await seenSetting(userId).write(next);
  };

  return {
    celebration,
    acknowledge,
    // A streak badge stays earned after the streak ends.
    earned: state
      ? milestones({ workouts: Infinity, streak: Infinity, habit: Infinity }).filter(
          (milestone) =>
            state[milestone.kind] >= milestone.count || !!seen?.includes(milestone.key),
        )
      : [],
  };
}
