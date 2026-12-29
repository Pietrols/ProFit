import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { CoachChat } from '@/features/coach/CoachChat';
import { CoachConsent } from '@/features/coach/CoachConsent';
import { CoachSettings } from '@/features/coach/CoachSettings';
import { chatSetting, useCoach, useStored } from '@/features/coach/useCoach';
import { OnlineNotice } from '@/features/community/OnlineNotice';
import { useOnline } from '@/features/community/useOnline';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

export default function CoachScreen() {
  const { space } = useAppTheme();
  const { api, userId, enabled, tone, save } = useCoach();
  const load = useCallback(() => api.status(), [api]);
  const status = useOnline('coach-status', load);
  const [turns, setTurns] = useStored(userId, chatSetting);
  const [settings, setSettings] = useState(false);

  if (status.data && !status.data.available)
    return (
      <Screen title="Coach">
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="No coach here yet"
          message="This ProFit server has no AI coach set up. Everything else works as usual."
        />
      </Screen>
    );
  if (!enabled)
    return (
      <Screen title="Coach">
        {status.data ? (
          <CoachConsent
            turnOn={async () => {
              await save({ coachEnabled: true });
              await status.refresh();
            }}
          />
        ) : (
          <OnlineNotice state={status} service="The coach" retry={() => void status.refresh()} />
        )}
      </Screen>
    );
  return (
    <Screen title="Coach">
      {status.error ? (
        <OnlineNotice state={status} service="The coach" retry={() => void status.refresh()} />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Button label="Build me a plan" onPress={() => router.push('/coach/plan')} />
        <Button
          label="Review my plan"
          variant="secondary"
          onPress={() => router.push('/coach/review')}
        />
        <Button
          label={settings ? 'Close settings' : 'Settings'}
          variant="secondary"
          onPress={() => setSettings(!settings)}
        />
      </View>
      {settings ? (
        <CoachSettings
          tone={tone}
          remaining={status.data?.remaining ?? null}
          save={save}
          clearChat={() => setTurns([])}
        />
      ) : null}
      {turns ? (
        <CoachChat
          turns={turns}
          setTurns={setTurns}
          ask={async (message, history) => {
            const answer = await api.ask(message, history);
            status.setData((before) => ({
              ...before,
              remaining: Math.max(0, before.remaining - 1),
            }));
            return answer;
          }}
        />
      ) : null}
    </Screen>
  );
}
