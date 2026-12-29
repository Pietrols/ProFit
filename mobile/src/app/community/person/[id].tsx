import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { OnlineNotice } from '@/features/community/OnlineNotice';
import { PersonPhoto } from '@/features/community/PersonRow';
import { SafetyCard } from '@/features/community/SafetyCard';
import { ShareCard } from '@/features/community/ShareCard';
import { useCommunityApi, useOnline } from '@/features/community/useOnline';
import { GOAL_OPTIONS, labelFor } from '@/features/profile/labels';
import { messageFor } from '@/lib/api/errors';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space } = useAppTheme();
  const api = useCommunityApi();
  const load = useCallback(() => api.person(id), [api, id]);
  const state = useOnline(`person:${id}`, load);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data } = state;
  if (!data)
    return (
      <Screen>
        <OnlineNotice state={state} retry={() => void state.refresh()} />
      </Screen>
    );
  const { person, shares } = data;
  const goal = labelFor(GOAL_OPTIONS, person.goal);
  async function toggleFollow() {
    setBusy(true);
    setError(null);
    try {
      const { following } = await api.follow(person.id, !person.following);
      state.setData((before) => ({
        ...before,
        person: {
          ...before.person,
          following,
          followers: before.person.followers + (following ? 1 : -1),
        },
      }));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          <PersonPhoto person={person} size={72} />
          <View style={{ flex: 1 }}>
            <AppText variant="title" accessibilityRole="header">
              {person.name}
            </AppText>
            <AppText color="text2">
              {[goal, `${person.followers} ${person.followers === 1 ? 'follower' : 'followers'}`]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        </View>
        {person.bio ? <AppText>{person.bio}</AppText> : null}
        {error ? <AppText color="caution">{error}</AppText> : null}
        {person.mine ? (
          <Button
            label="Edit my public profile"
            variant="secondary"
            onPress={() => router.push('/community/profile')}
          />
        ) : (
          <Button
            label={person.following ? 'Following' : 'Follow'}
            accessibilityState={{ selected: person.following, disabled: busy }}
            variant={person.following ? 'secondary' : 'primary'}
            disabled={busy}
            onPress={() => void toggleFollow()}
          />
        )}
      </Card>
      {shares.length ? null : <AppText color="text2">Nothing shared yet.</AppText>}
      {shares.map((share) => (
        <ShareCard key={share.id} share={share} showAuthor={false} />
      ))}
      {person.mine ? null : (
        <SafetyCard subject={{ kind: 'person', targetId: person.id }} person={person} />
      )}
    </Screen>
  );
}
