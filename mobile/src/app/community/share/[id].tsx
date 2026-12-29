import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import type { Share } from '@/features/community/api';
import { BundleView } from '@/features/community/BundleView';
import { copyShare } from '@/features/community/copyShare';
import { OnlineNotice } from '@/features/community/OnlineNotice';
import { PersonRow } from '@/features/community/PersonRow';
import { SafetyCard } from '@/features/community/SafetyCard';
import { shareFacts } from '@/features/community/ShareCard';
import { useCommunityApi, useOnline } from '@/features/community/useOnline';
import { useExerciseLibrary } from '@/features/exercises/useExerciseLibrary';
import { useSyncContext } from '@/features/sync/SyncProvider';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

export default function ShareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useCommunityApi();
  const load = useCallback(() => api.share(id), [api, id]);
  const state = useOnline(`share:${id}`, load);
  const { data: share } = state;
  if (!share)
    return (
      <Screen>
        <OnlineNotice state={state} retry={() => void state.refresh()} />
      </Screen>
    );
  return (
    <SharedPlan share={share} update={(patch) => state.setData((s) => ({ ...s, ...patch }))} />
  );
}

// Photos live with their owner, so a copy needs its own. One that cannot be fetched is left out.
function useCopyPhotos() {
  const { photos } = useSyncContext();
  return async (userId: string, share: Share) => {
    const copies: (string | null)[] = [];
    for (const { photoId } of share.content.customExercises) {
      const uri = photoId ? await photos.photoUri(userId, photoId) : null;
      copies.push(uri ? await photos.addPhoto(userId, uri).catch(() => null) : null);
    }
    return copies;
  };
}

function SharedPlan({ share, update }: { share: Share; update: (patch: Partial<Share>) => void }) {
  const api = useCommunityApi();
  const auth = useAuth();
  const { db, engine } = useSyncContext();
  const library = useExerciseLibrary();
  const copyPhotos = useCopyPhotos();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  const copy = () =>
    run(async () => {
      if (auth.status !== 'signedIn') return;
      const photoIds = await copyPhotos(auth.userId, share);
      setCopiedId(await copyShare(db, auth.userId, share, photoIds, new Date()));
      void engine.noteLocalChange();
    });
  return (
    <Screen title={share.title}>
      <Card>
        <PersonRow person={share.author} />
        <AppText color="text2">{shareFacts(share)}</AppText>
        {share.note ? <AppText>{share.note}</AppText> : null}
        {error ? (
          <AppText color="caution" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        {copiedId ? (
          <>
            <AppText color="accent2" accessibilityLiveRegion="polite">
              Copied to your plans. It is yours now: change anything.
            </AppText>
            <Button
              label="Open my copy"
              onPress={() => router.push({ pathname: '/plans/form', params: { id: copiedId } })}
            />
          </>
        ) : (
          <Button
            label={busy ? 'Working' : 'Copy to my plans'}
            disabled={busy}
            onPress={() => void copy()}
          />
        )}
        <Button
          label={share.liked ? 'Liked' : 'Like'}
          accessibilityState={{ selected: share.liked, disabled: busy }}
          variant="secondary"
          disabled={busy}
          onPress={() => void run(async () => update(await api.like(share.id, !share.liked)))}
        />
      </Card>
      <BundleView bundle={share.content} find={library.find} />
      {share.mine ? (
        <Card>
          {removing ? (
            <>
              <AppText>
                Stop sharing this? People who copied it keep their copy. Your own plan stays.
              </AppText>
              <Button
                label="Stop sharing"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await api.remove(share.id);
                    router.back();
                  })
                }
              />
              <Button label="Keep it" variant="secondary" onPress={() => setRemoving(false)} />
            </>
          ) : (
            <Button
              label="Remove from the community"
              variant="secondary"
              onPress={() => setRemoving(true)}
            />
          )}
        </Card>
      ) : (
        <SafetyCard subject={{ kind: 'share', targetId: share.id }} person={share.author} />
      )}
    </Screen>
  );
}
