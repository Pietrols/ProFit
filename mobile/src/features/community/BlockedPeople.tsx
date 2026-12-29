import { useCallback, useState } from 'react';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { useCommunityApi, useOnline } from './useOnline';

// Only there when someone is blocked, so most people never see it.
export function BlockedPeople() {
  const api = useCommunityApi();
  const load = useCallback(() => api.blocked(), [api]);
  const state = useOnline('blocked-people', load);
  const [error, setError] = useState<string | null>(null);
  if (!state.data?.people.length) return null;
  async function unblock(id: string) {
    setError(null);
    try {
      await api.block(id, false);
      await state.refresh();
    } catch (e) {
      setError(messageFor(e));
    }
  }
  return (
    <Card>
      <AppText variant="title">People you blocked</AppText>
      {error ? <AppText color="caution">{error}</AppText> : null}
      {state.data.people.map(({ id, name }) => (
        <Button
          key={id}
          label={`Unblock ${name}`}
          variant="secondary"
          onPress={() => void unblock(id)}
        />
      ))}
    </Card>
  );
}
