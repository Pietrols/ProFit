import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useMe } from '@/features/auth/AuthProvider';
import type { PublicProfile } from '@/features/community/api';
import { BlockedPeople } from '@/features/community/BlockedPeople';
import { OnlineNotice } from '@/features/community/OnlineNotice';
import { PersonPhoto } from '@/features/community/PersonRow';
import { COMMUNITY_RULES } from '@/features/community/rules';
import { useCommunityApi, useOnline } from '@/features/community/useOnline';
import { pickPhoto } from '@/features/media/pickPhoto';
import { useSyncContext } from '@/features/sync/SyncProvider';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CheckRow } from '@/ui/CheckRow';
import { Screen } from '@/ui/Screen';
import { SwitchRow } from '@/ui/SwitchRow';
import { TextField } from '@/ui/TextField';

export default function PublicProfileScreen() {
  const api = useCommunityApi();
  const load = useCallback(() => api.profile(), [api]);
  const state = useOnline('my-public-profile', load);
  return (
    <Screen title="Public profile">
      {state.data ? (
        <ProfileEditor start={state.data} />
      ) : (
        <OnlineNotice state={state} retry={() => void state.refresh()} />
      )}
      <BlockedPeople />
    </Screen>
  );
}

function ProfileEditor({ start }: { start: PublicProfile }) {
  const api = useCommunityApi();
  const { photos } = useSyncContext();
  const { me } = useMe();
  const [form, setForm] = useState(start);
  const [agreedBefore, setAgreedBefore] = useState(start.rulesAccepted);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  if (!me) return <AppText color="text2">Your profile has not reached this phone yet.</AppText>;
  const { user } = me;

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text, bad: false });
    } catch (e) {
      setMessage({ text: messageFor(e), bad: true });
    } finally {
      setBusy(false);
    }
  }
  const choosePhoto = () =>
    run(async () => {
      const uri = await pickPhoto();
      if (!uri) return null;
      const photoId = await photos.addPhoto(user.id, uri);
      setForm((before) => ({ ...before, photoId }));
      return 'Photo ready. Save to show it.';
    });
  const save = () =>
    run(async () => {
      // The server only accepts a photo it already has.
      await photos.uploadPending(user.id);
      const saved = await api.saveProfile({ ...form, bio: form.bio.trim() });
      setForm(saved);
      setAgreedBefore(saved.rulesAccepted);
      return saved.isPublic
        ? 'Saved. People can find you now.'
        : 'Saved. Nobody else can see your profile or what you shared.';
    });
  return (
    <Card>
      <SwitchRow
        label="Public profile"
        hint="Off: nobody can find you, and everything you shared is hidden."
        value={form.isPublic}
        disabled={busy}
        onChange={(isPublic) => setForm({ ...form, isPublic })}
      />
      {form.isPublic && !agreedBefore ? (
        <>
          <AppText variant="title">Community rules</AppText>
          {COMMUNITY_RULES.map((rule) => (
            <AppText key={rule}>• {rule}</AppText>
          ))}
          <AppText color="text2">
            Anyone can report what breaks them. We can remove it, and hide a profile that keeps
            doing it.
          </AppText>
          <CheckRow
            label="I will follow the community rules"
            checked={form.rulesAccepted}
            disabled={busy}
            onChange={(rulesAccepted) => setForm({ ...form, rulesAccepted })}
          />
        </>
      ) : null}
      <View style={{ alignItems: 'flex-start' }}>
        <PersonPhoto
          person={{ name: user.displayName, avatarUrl: user.avatarUrl, photoId: form.photoId }}
          size={72}
        />
      </View>
      {photos.available ? (
        <Button
          label={form.photoId ? 'Change photo' : 'Choose a photo'}
          variant="secondary"
          disabled={busy}
          onPress={() => void choosePhoto()}
        />
      ) : null}
      {form.photoId ? (
        <Button
          label="Remove photo"
          variant="secondary"
          disabled={busy}
          onPress={() => setForm({ ...form, photoId: null })}
        />
      ) : null}
      <TextField
        label="About you"
        value={form.bio}
        maxLength={160}
        multiline
        editable={!busy}
        onChangeText={(bio) => setForm({ ...form, bio })}
      />
      <SwitchRow
        label="Show my goal"
        value={form.showGoal}
        disabled={busy}
        onChange={(showGoal) => setForm({ ...form, showGoal })}
      />
      <AppText variant="caption" color="text2">
        Others see your name ({user.displayName}), this photo or your Google photo, what you write
        here and what you share. Never your email, weight, meals or workouts.
      </AppText>
      {message ? (
        <AppText color={message.bad ? 'caution' : 'accent2'} accessibilityLiveRegion="polite">
          {message.text}
        </AppText>
      ) : null}
      <Button
        label={busy ? 'Saving' : 'Save'}
        disabled={busy || (form.isPublic && !form.rulesAccepted)}
        onPress={() => void save()}
      />
    </Card>
  );
}
