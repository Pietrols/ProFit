import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { DayTotalsCard } from '@/features/nutrition/DayTotalsCard';
import { MealCard } from '@/features/nutrition/MealCard';
import { MEALS } from '@/features/nutrition/model';
import { useNutritionDay, useNutritionProfile } from '@/features/nutrition/useNutrition';
import { WaterCard } from '@/features/nutrition/WaterCard';
import { SyncBanner } from '@/features/sync/SyncBanner';
import { addDays, formatDay, localDay } from '@/lib/dates';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

export default function FoodScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const today = localDay(new Date());
  // The calendar opens a day by its date; null keeps following today across midnight.
  const [picked, setPicked] = useState<{ from: string | undefined; date: string | null }>({
    from: undefined,
    date: null,
  });
  if (picked.from !== params.date)
    setPicked({ from: params.date, date: isDay(params.date) ? params.date : null });
  const date = picked.date ?? today;
  const day = useNutritionDay(date);
  const { depth, targetFor, macrosFor } = useNutritionProfile();
  const [error, setError] = useState<string | null>(null);
  const move = (by: number) => {
    const next = addDays(date, by);
    setPicked({ ...picked, date: next === today ? null : next });
  };
  const { data } = day;
  const target = targetFor(data?.weightKg ?? null);
  return (
    <Screen title="Food">
      <SyncBanner />
      <DayBar label={formatDay(date, today)} isToday={date === today} move={move} />
      {day.error ? (
        <>
          <AppText color="caution">{day.error}</AppText>
          <Button label="Try again" variant="secondary" onPress={day.retry} />
        </>
      ) : null}
      {error ? <AppText color="caution">{error}</AppText> : null}
      {!data && !day.error ? (
        <EmptyState icon="restaurant-outline" title="Loading" message="Reading your meals." />
      ) : null}
      {data ? (
        <>
          <DayTotalsCard
            entries={data.entries}
            depth={depth}
            target={target}
            macros={depth === 'simple' ? null : macrosFor(target, data.weightKg)}
            finished={date < today}
          />
          {MEALS.map((meal) => (
            <MealCard
              key={meal}
              date={date}
              meal={meal}
              entries={data.entries.filter((entry) => entry.meal === meal)}
              yesterday={data.before.filter((entry) => entry.meal === meal)}
              copy={(entries) => day.copyMeal(entries, date)}
            />
          ))}
          {depth === 'detailed' ? (
            <WaterCard
              water={data.water}
              add={(change) => {
                setError(null);
                day
                  .addWater(date, change)
                  .catch((e: unknown) =>
                    setError(e instanceof Error ? e.message : 'Could not save water.'),
                  );
              }}
            />
          ) : null}
        </>
      ) : null}
      <Button label="Calendar" variant="secondary" onPress={() => router.push('/meals/calendar')} />
      <Button label="Usual foods" variant="secondary" onPress={() => router.push('/meals/usual')} />
      <Button
        label="Food settings"
        variant="secondary"
        onPress={() => router.push('/meals/settings')}
      />
    </Screen>
  );
}

function DayBar({
  label,
  isToday,
  move,
}: {
  label: string;
  isToday: boolean;
  move: (by: number) => void;
}) {
  const { space } = useAppTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.sm,
      }}
    >
      <Button
        label="‹"
        accessibilityLabel="Day before"
        variant="secondary"
        onPress={() => move(-1)}
      />
      <AppText variant="title" accessibilityLiveRegion="polite">
        {label}
      </AppText>
      <Button
        label="›"
        accessibilityLabel="Day after"
        variant="secondary"
        disabled={isToday}
        onPress={() => move(1)}
      />
    </View>
  );
}
