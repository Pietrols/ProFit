import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import type { OnlineState } from './useOnline';

// Loading, offline and failed states for community screens. Says that training is not affected.
export function OnlineNotice({
  state,
  retry,
}: {
  state: Pick<OnlineState<unknown>, 'data' | 'error' | 'offline'>;
  retry: () => void;
}) {
  const { space } = useAppTheme();
  if (!state.error)
    return state.data === null ? (
      <EmptyState icon="people-outline" title="Loading" message="Fetching from the community." />
    ) : null;
  return (
    <View style={{ gap: space.md }}>
      <EmptyState
        icon={state.offline ? 'cloud-offline-outline' : 'warning-outline'}
        title={state.offline ? 'You are offline' : 'Could not load this'}
        message={
          state.offline
            ? 'The community needs a connection. Your plans, workouts and meals still work.'
            : state.error
        }
      />
      <Button label="Try again" variant="secondary" onPress={retry} />
    </View>
  );
}
