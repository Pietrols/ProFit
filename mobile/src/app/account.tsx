import * as Linking from 'expo-linking';
import { useState } from 'react';
import { config } from '@/config';
import { exportData } from '@/features/account/exportData';
import { chooseFolder } from '@/features/account/files';
import { removeLocalAccount } from '@/features/account/localAccount';
import { useAuth, useAuthStore } from '@/features/auth/AuthProvider';
import { mediaFiles } from '@/features/media/files';
import { useSyncContext } from '@/features/sync/SyncProvider';
import { messageFor } from '@/lib/api/errors';
import { kvStore } from '@/lib/storage/local';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

export default function AccountScreen() {
  return (
    <Screen title="Your data">
      <SaveCopy />
      <Card>
        <AppText variant="title">Privacy</AppText>
        <AppText>What ProFit keeps, who can see it and why.</AppText>
        <Button
          label="Read the privacy policy"
          variant="secondary"
          onPress={() => void Linking.openURL(`${config.apiUrl}/privacy`)}
        />
      </Card>
      <DeleteAccount />
    </Screen>
  );
}

function SaveCopy() {
  const { api } = useAuthStore();
  const auth = useAuth();
  const { engine, photos } = useSyncContext();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  async function save() {
    if (auth.status !== 'signedIn') return;
    setBusy(true);
    setMessage(null);
    try {
      const folder = await chooseFolder();
      if (!folder) return;
      await engine.sync(); // The copy comes from the server, so send what is still waiting.
      const photoUri = (id: string) => photos.photoUri(auth.userId, id);
      const { missing } = await exportData({ api, folder, photoUri });
      const left = engine.getStatus().pending;
      setMessage({
        text: [
          'Saved.',
          missing ? `${missing} photos could not be added.` : '',
          left ? `${left} recent changes have not synced yet and are not in this copy.` : '',
        ]
          .filter(Boolean)
          .join(' '),
        bad: missing > 0 || left > 0,
      });
    } catch (e) {
      setMessage({ text: messageFor(e), bad: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <AppText variant="title">Save a copy</AppText>
      <AppText>
        Everything ProFit holds about you in one file, with your photos beside it. Keep it somewhere
        safe: anyone who has the file can read it.
      </AppText>
      {message ? (
        <AppText color={message.bad ? 'caution' : 'accent2'} accessibilityLiveRegion="polite">
          {message.text}
        </AppText>
      ) : null}
      <Button
        label={busy ? 'Saving' : 'Save my data'}
        disabled={busy}
        onPress={() => void save()}
      />
    </Card>
  );
}

function DeleteAccount() {
  const auth = useAuthStore();
  const { db } = useSyncContext();
  const [asking, setAsking] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await auth.deleteAccount((userId) =>
        removeLocalAccount({ db, store: kvStore, files: mediaFiles }, userId),
      );
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }
  return (
    <Card>
      <AppText variant="title">Delete my account</AppText>
      <AppText>
        Deletes your profile, plans, workouts, weight, meals, photos and everything you shared. It
        cannot be undone.
      </AppText>
      {!asking ? (
        <Button label="Delete my account" variant="secondary" onPress={() => setAsking(true)} />
      ) : (
        <>
          <AppText color="text2">
            Plans that others copied stay with them. Other phones you signed in on keep their local
            copy until ProFit is removed from them.
          </AppText>
          <TextField
            label="Type DELETE to confirm"
            value={word}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!busy}
            onChangeText={setWord}
          />
          {error ? (
            <AppText color="caution" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button
            label={busy ? 'Deleting' : 'Delete everything'}
            disabled={busy || word.trim().toUpperCase() !== 'DELETE'}
            onPress={() => void remove()}
          />
          <Button
            label="Keep my account"
            variant="secondary"
            disabled={busy}
            onPress={() => {
              setAsking(false);
              setWord('');
            }}
          />
        </>
      )}
    </Card>
  );
}
