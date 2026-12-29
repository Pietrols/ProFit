import { useState } from 'react';
import type { CoachReview } from '@/features/coach/api';
import { applyChange, readableChanges, type ProposedChange } from '@/features/coach/proposals';
import { declinedSetting, MAX_DECLINED, useCoach, useStored } from '@/features/coach/useCoach';
import { useExerciseLibrary } from '@/features/exercises/useExerciseLibrary';
import { PlanState } from '@/features/plans/PlanState';
import { usePlans } from '@/features/plans/usePlans';
import { useSyncContext } from '@/features/sync/SyncProvider';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

export default function CoachReviewScreen() {
  const { api, userId } = useCoach();
  const { db, engine } = useSyncContext();
  const { find } = useExerciseLibrary();
  const plans = usePlans();
  const [declined, setDeclined] = useStored(userId, declinedSetting);
  const [review, setReview] = useState<CoachReview | null>(null);
  const [settled, setSettled] = useState<Record<string, 'applied' | 'declined'>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!plans.data) return <PlanState error={plans.error} retry={plans.retry} />;
  const { exercises } = plans.data;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  const ask = () =>
    run(async () => {
      // The coach reads the server's copy, so send anything still waiting on this phone first.
      await engine.sync();
      setReview(await api.review(declined ?? []));
      setSettled({});
    });
  const apply = (row: ProposedChange) =>
    run(async () => {
      if (!userId) return;
      await applyChange(db, userId, row, find, new Date());
      void engine.noteLocalChange();
      setSettled((before) => ({ ...before, [row.change.planExerciseId]: 'applied' }));
      plans.retry();
    });
  const decline = (row: ProposedChange) => {
    setSettled((before) => ({ ...before, [row.change.planExerciseId]: 'declined' }));
    setDeclined(
      [...(declined ?? []), `${row.title}: ${row.after}`.slice(0, 300)].slice(-MAX_DECLINED),
    );
  };
  const open = readableChanges(review?.changes ?? [], exercises, find).filter(
    (row) => !settled[row.change.planExerciseId],
  );
  const applied = Object.values(settled).filter((value) => value === 'applied').length;
  return (
    <Screen title="Plan review">
      <AppText color="text2">
        The coach compares your active plan with what you logged in the last four weeks. Each idea
        shows its reason. Nothing changes until you tap Apply.
      </AppText>
      <Button
        label={
          busy && !review ? 'Reading your training' : review ? 'Review again' : 'Review my plan'
        }
        variant={review ? 'secondary' : 'primary'}
        disabled={busy || declined === null}
        onPress={() => void ask()}
      />
      {error ? (
        <AppText color="caution" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {review ? (
        <Card>
          <AppText>{review.summary}</AppText>
          {applied ? (
            <AppText color="accent2" accessibilityLiveRegion="polite">
              {applied} {applied === 1 ? 'change' : 'changes'} added to your plan.
            </AppText>
          ) : null}
          {!open.length ? <AppText color="text2">No open suggestions.</AppText> : null}
        </Card>
      ) : null}
      {open.map((row) => (
        <Card key={row.change.planExerciseId}>
          <AppText variant="title">{row.title}</AppText>
          <AppText>{row.change.reason}</AppText>
          <AppText color="text2">Now: {row.before}</AppText>
          <AppText color="accent2">After: {row.after}</AppText>
          <Button
            label="Apply"
            accessibilityLabel={`Apply: ${row.title}`}
            disabled={busy}
            onPress={() => void apply(row)}
          />
          <Button
            label="No thanks"
            accessibilityLabel={`No thanks: ${row.title}`}
            variant="secondary"
            disabled={busy}
            onPress={() => decline(row)}
          />
        </Card>
      ))}
    </Screen>
  );
}
