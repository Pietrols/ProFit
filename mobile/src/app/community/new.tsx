import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { toBundle, type Bundle } from '@/features/community/bundle';
import { BundleView } from '@/features/community/BundleView';
import { OnlineNotice } from '@/features/community/OnlineNotice';
import { RulesAgreement } from '@/features/community/RulesAgreement';
import { useCommunityApi, useOnline } from '@/features/community/useOnline';
import { useMe } from '@/features/auth/AuthProvider';
import { useExerciseLibrary } from '@/features/exercises/useExerciseLibrary';
import { PlanState } from '@/features/plans/PlanState';
import { usePlans } from '@/features/plans/usePlans';
import { useSyncContext } from '@/features/sync/SyncProvider';
import { messageFor } from '@/lib/api/errors';
import { randomId } from '@/lib/randomId';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CheckRow } from '@/ui/CheckRow';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

// Shares a whole plan (planId) or one of its days as a single workout (dayId).
export default function NewShareScreen() {
  const { planId, dayId } = useLocalSearchParams<{ planId?: string; dayId?: string }>();
  const plans = usePlans();
  const library = useExerciseLibrary();
  if (plans.error || library.error || !plans.data || !library.exercises)
    return (
      <PlanState
        error={plans.error ?? library.error}
        retry={() => {
          plans.retry();
          library.retry();
        }}
      />
    );
  const day = plans.data.days.find((row) => row.id === dayId);
  const plan = plans.data.plans.find((row) => row.id === (day?.planId ?? planId));
  if (!plan || (dayId && !day)) return <PlanState error={null} retry={plans.retry} missing />;
  const days = day
    ? [{ ...day, weekday: null }]
    : plans.data.days.filter((d) => d.planId === plan.id);
  let bundle: Bundle | null = null;
  let problem = '';
  try {
    bundle = toBundle(
      day ? { ...plan, shape: 'cycle' } : plan,
      days,
      plans.data.exercises,
      library.find,
    );
  } catch (e) {
    problem = e instanceof Error ? e.message : 'This cannot be shared yet.';
  }
  if (!bundle)
    return (
      <Screen title="Share">
        <EmptyState icon="people-outline" title="Not ready to share" message={problem} />
      </Screen>
    );
  return (
    <ShareForm
      kind={day ? 'workout' : 'plan'}
      name={day?.name ?? plan.name}
      bundle={bundle}
      find={library.find}
    />
  );
}

function ShareForm({
  kind,
  name,
  bundle,
  find,
}: {
  kind: 'plan' | 'workout';
  name: string;
  bundle: Bundle;
  find: ReturnType<typeof useExerciseLibrary>['find'];
}) {
  const api = useCommunityApi();
  const { me } = useMe();
  const { photos } = useSyncContext();
  const load = useCallback(() => api.profile(), [api]);
  const profile = useOnline('my-public-profile', load);
  // One id for this screen: tapping Share again after a lost reply cannot post twice.
  const [id] = useState(randomId);
  const [title, setTitle] = useState(name);
  const [note, setNote] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profile.data)
    return (
      <Screen title="Share">
        <OnlineNotice state={profile} retry={() => void profile.refresh()} />
      </Screen>
    );
  const mine = profile.data;
  const ready = (mine.isPublic || agreed) && (mine.rulesAccepted || rules);
  async function send() {
    if (!me) return;
    setBusy(true);
    setError(null);
    try {
      await photos.uploadPending(me.user.id);
      if (!mine.isPublic || !mine.rulesAccepted)
        await api.saveProfile({ ...mine, isPublic: true, rulesAccepted: true });
      const share = await api.post({
        id,
        kind,
        title: title.trim(),
        note: note.trim(),
        content: bundle,
      });
      router.replace({ pathname: '/community/share/[id]', params: { id: share.id } });
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }
  return (
    <Screen title={kind === 'plan' ? 'Share plan' : 'Share workout'}>
      <Card>
        <TextField
          label="Title"
          value={title}
          maxLength={80}
          editable={!busy}
          onChangeText={setTitle}
        />
        <TextField
          label="Note (optional)"
          hint="Who it suits, or what to watch for."
          value={note}
          maxLength={280}
          multiline
          editable={!busy}
          onChangeText={setNote}
        />
        <AppText color="text2">
          Anyone using ProFit can see and copy what is below. Your own target weights are left out.
          Later changes to your plan do not change this copy.
        </AppText>
        {mine.isPublic ? null : (
          <CheckRow
            label={`Make my profile public as ${me?.user.displayName ?? 'me'}`}
            checked={agreed}
            disabled={busy}
            onChange={setAgreed}
          />
        )}
        {mine.rulesAccepted ? null : (
          <RulesAgreement agreed={rules} disabled={busy} onChange={setRules} />
        )}
        {error ? <AppText color="caution">{error}</AppText> : null}
        <Button
          label={busy ? 'Sharing' : 'Share with the community'}
          disabled={busy || !title.trim() || !ready}
          onPress={() => void send()}
        />
      </Card>
      <AppText variant="title">What people will see</AppText>
      <BundleView bundle={bundle} find={find} />
    </Screen>
  );
}
