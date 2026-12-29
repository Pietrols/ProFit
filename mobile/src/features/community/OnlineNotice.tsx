import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import type { OnlineState } from './useOnline';

// Loading, offline and failed states for screens that need the server. Says that training is not
// affected.
export function OnlineNotice({
  state,
  retry,
  service = 'The community',
}: {
  state: Pick<OnlineState<unknown>, 'data' | 'error' | 'offline'>;
  retry: () => void;
  service?: string;
}) {
  const { space } = useAppTheme();
  if (!state.error)
    return state.data === null ? (
      <EmptyState icon="cloud-download-outline" title="Loading" message="One moment." />
    ) : null;
  return (
    <View style={{ gap: space.md }}>
      <EmptyState
        icon={state.offline ? 'cloud-offline-outline' : 'warning-outline'}
        title={state.offline ? 'You are offline' : 'Could not load this'}
        message={
          state.offline
            ? `${service} needs a connection. Your plans, workouts and meals still work.`
            : state.error
        }
      />
      <Button label="Try again" variant="secondary" onPress={retry} />
    </View>
  );
}
