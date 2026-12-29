import { router } from 'expo-router';
import { useState } from 'react';
import type { CoachPlan } from '@/features/coach/api';
import { planBundle } from '@/features/coach/proposals';
import { useCoach } from '@/features/coach/useCoach';
import type { Bundle } from '@/features/community/bundle';
import { BundleView } from '@/features/community/BundleView';
import { copyShare } from '@/features/community/copyShare';
import { useExerciseLibrary } from '@/features/exercises/useExerciseLibrary';
import { useSyncContext } from '@/features/sync/SyncProvider';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

const IDEAS = [
  'Three days a week, whole body, for a beginner',
  'Four days a week to build muscle',
  'Short home workouts without equipment',
];

export default function CoachPlanScreen() {
  const { api, userId } = useCoach();
  const { db, engine } = useSyncContext();
  const { find } = useExerciseLibrary();
  const [request, setRequest] = useState('');
  const [proposal, setProposal] = useState<{ plan: CoachPlan; bundle: Bundle } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  const askFor = () =>
    run(async () => {
      const plan = await api.plan(request.trim());
      setProposal({ plan, bundle: planBundle(plan, find) });
    });
  const accept = () =>
    run(async () => {
      if (!proposal || !userId) return;
      const share = { title: proposal.plan.title, content: proposal.bundle };
      const id = await copyShare(db, userId, share, [], new Date());
      void engine.noteLocalChange();
      router.replace({ pathname: '/plans/form', params: { id } });
    });
  return (
    <Screen title="Build a plan">
      <Card>
        <TextField
          label="What do you want?"
          hint="Days a week, time, equipment, what you enjoy or want to avoid."
          value={request}
          maxLength={1000}
          multiline
          editable={!busy}
          onChangeText={setRequest}
        />
        {!request
          ? IDEAS.map((idea) => (
              <Button
                key={idea}
                label={idea}
                variant="secondary"
                onPress={() => setRequest(idea)}
              />
            ))
          : null}
        <Button
          label={busy && !proposal ? 'Writing your plan' : proposal ? 'Try again' : 'Write a plan'}
          disabled={busy || !request.trim()}
          variant={proposal ? 'secondary' : 'primary'}
          onPress={() => void askFor()}
        />
        {error ? (
          <AppText color="caution" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
      </Card>
      {proposal ? (
        <>
          <Card>
            <AppText variant="label" color="accent2">
              Proposal
            </AppText>
            <AppText variant="title">{proposal.plan.title}</AppText>
            <AppText>{proposal.plan.reason}</AppText>
            <AppText color="text2">
              Nothing is saved yet. Weights are left open: log your first session and ProFit
              suggests the next step from there.
            </AppText>
            <Button label="Add to my plans" disabled={busy} onPress={() => void accept()} />
          </Card>
          <BundleView bundle={proposal.bundle} find={find} />
        </>
      ) : null}
    </Screen>
  );
}
