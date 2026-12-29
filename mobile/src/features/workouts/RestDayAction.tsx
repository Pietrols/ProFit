import { useRef, useState } from 'react';
import { localDay } from '@/lib/dates';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import type { Plan, PlanDay } from '../plans/types';
import { restDoneToday } from './restDays';
import type { WorkoutOverviewState } from './useWorkoutOverview';

// Runs one rest-day write at a time and keeps its error on screen.
function useRestDayWrite() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the rest day.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function RestDayAction({
  plan,
  day,
  workouts,
}: {
  plan: Plan;
  day: PlanDay;
  workouts: WorkoutOverviewState;
}) {
  const write = useRestDayWrite();
  // Two rest days in a row: today's is already recorded, so the next one waits for its own date.
  if (restDoneToday(workouts.data?.latestCompletion ?? null, localDay(new Date()))) return null;
  return (
    <>
      {write.error ? <AppText color="caution">{write.error}</AppText> : null}
      <Button
        label={workouts.data ? 'Rest day done' : 'Loading workouts'}
        disabled={write.busy || !workouts.data || !!workouts.error}
        onPress={() => void write.run(() => workouts.completeRest(plan, day))}
      />
    </>
  );
}

export function RestDayDone({ workouts }: { workouts: WorkoutOverviewState }) {
  const write = useRestDayWrite();
  const latest = workouts.data?.latestCompletion ?? null;
  if (!latest || !restDoneToday(latest, localDay(new Date()))) return null;
  return (
    <>
      <AppText color="accent2" accessibilityLiveRegion="polite">
        {latest.snapshot.dayName}: rest day recorded.
      </AppText>
      {write.error ? <AppText color="caution">{write.error}</AppText> : null}
      <Button
        label="Undo rest day"
        variant="secondary"
        disabled={write.busy}
        onPress={() => void write.run(() => workouts.undoRest(latest.id))}
      />
    </>
  );
}
