import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { OnlineNotice } from '@/features/community/OnlineNotice';
import { ShareCard } from '@/features/community/ShareCard';
import type { FeedFilter } from '@/features/community/api';
import { useCommunityApi, useOnline } from '@/features/community/useOnline';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { ChipGroup } from '@/ui/ChipGroup';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { SearchField } from '@/ui/SearchField';

export default function CommunityScreen() {
  const [filter, setFilter] = useState<FeedFilter>({ scope: 'everyone', kind: null, q: '' });
  const [typed, setTyped] = useState('');
  return (
    <Screen title="Community">
      <Button
        label="My public profile"
        variant="secondary"
        onPress={() => router.push('/community/profile')}
      />
      <SearchField
        label="Search the community"
        placeholder="A plan or a person"
        value={typed}
        onChangeText={(q) => {
          setTyped(q);
          // Clearing the box shows everything again without another tap.
          if (!q.trim()) setFilter({ ...filter, q: '' });
        }}
      />
      {typed.trim() && typed.trim() !== filter.q ? (
        <Button
          label={`Search for ${typed.trim()}`}
          onPress={() => setFilter({ ...filter, q: typed.trim() })}
        />
      ) : null}
      <ChipGroup
        label="From"
        value={filter.scope}
        clearable={false}
        options={[
          { value: 'everyone', label: 'Everyone' },
          { value: 'following', label: 'People I follow' },
        ]}
        onChange={(scope) => scope && setFilter({ ...filter, scope })}
      />
      <ChipGroup
        label="Show"
        value={filter.kind}
        options={[
          { value: 'plan', label: 'Plans' },
          { value: 'workout', label: 'Workouts' },
        ]}
        onChange={(kind) => setFilter({ ...filter, kind })}
      />
      <Feed key={JSON.stringify(filter)} filter={filter} />
    </Screen>
  );
}

function Feed({ filter }: { filter: FeedFilter }) {
  const api = useCommunityApi();
  const load = useCallback(() => api.feed(filter, null), [api, filter]);
  const feed = useOnline(JSON.stringify(filter), load);
  const [more, setMore] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const { data } = feed;
  async function loadMore() {
    if (!data?.next || more.busy) return;
    setMore({ busy: true, error: null });
    try {
      const page = await api.feed(filter, data.next);
      feed.setData((before) => {
        const known = new Set(before.items.map((item) => item.id));
        return {
          next: page.next,
          items: [...before.items, ...page.items.filter((item) => !known.has(item.id))],
        };
      });
      setMore({ busy: false, error: null });
    } catch (error) {
      setMore({ busy: false, error: messageFor(error) });
    }
  }
  if (!data) return <OnlineNotice state={feed} retry={() => void feed.refresh()} />;
  return (
    <>
      <OnlineNotice state={feed} retry={() => void feed.refresh()} />
      {data.items.length ? null : <NothingFound filter={filter} />}
      {data.items.map((share) => (
        <ShareCard key={share.id} share={share} />
      ))}
      {more.error ? <AppText color="caution">{more.error}</AppText> : null}
      {data.next ? (
        <Button
          label={more.busy ? 'Loading' : 'Show more'}
          variant="secondary"
          disabled={more.busy}
          onPress={() => void loadMore()}
        />
      ) : null}
    </>
  );
}

function NothingFound({ filter }: { filter: FeedFilter }) {
  if (filter.q)
    return (
      <EmptyState
        icon="search-outline"
        title="Nothing found"
        message="Try a shorter word, or look at everyone."
      />
    );
  if (filter.scope === 'following')
    return (
      <EmptyState
        icon="people-outline"
        title="Nobody yet"
        message="Follow people from their profile and what they share shows up here."
      />
    );
  return (
    <EmptyState
      icon="people-outline"
      title="Be the first"
      message="Open one of your plans and share it. Others can copy it and make it their own."
    />
  );
}
