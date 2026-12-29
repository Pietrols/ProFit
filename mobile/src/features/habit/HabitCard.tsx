import { router } from 'expo-router';
import { useState } from 'react';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CheckRow } from '@/ui/CheckRow';
import type { StreaksState } from '../streaks/useStreaks';
import { streakLabel } from '../streaks/streaks';
import { habitFinished } from './habitLog';

export function HabitCard({
  streaks,
  nameOf,
}: {
  streaks: StreaksState;
  nameOf: (exerciseId: string) => string;
}) {
  const [error, setError] = useState<string | null>(null);
  const { data } = streaks;
  const ids = [...new Set(data?.habitIds ?? [])];
  const done = data?.habitToday?.doneIds ?? [];
  const finished = habitFinished({ targetIds: ids, doneIds: done });
  async function tick(id: string, checked: boolean) {
    setError(null);
    try {
      await streaks.tickHabit(id, checked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this tick.');
    }
  }
  return (
    <Card>
      <AppText variant="label" color="accent2">
        Every day
      </AppText>
      <AppText variant="title">Daily habit</AppText>
      {data?.habit.count ? (
        <AppText color="accent2">{streakLabel(data.habit.count, 'day')}</AppText>
      ) : null}
      {streaks.error ? <AppText color="caution">{streaks.error}</AppText> : null}
      {data && !ids.length ? (
        <AppText color="text2">Add exercises for a routine you want to do every day.</AppText>
      ) : null}
      {ids.map((id) => (
        <CheckRow
          key={id}
          label={nameOf(id)}
          checked={done.includes(id)}
          onChange={(checked) => void tick(id, checked)}
        />
      ))}
      {finished ? <AppText color="text2">All done for today.</AppText> : null}
      {error ? <AppText color="caution">{error}</AppText> : null}
      <Button
        label="Edit daily habit"
        variant="secondary"
        onPress={() => router.push('/plans/habit')}
      />
    </Card>
  );
}
