import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { MEAL_LABELS, type Meal, type MealEntry } from './model';
import { dayTotals, showAmount } from './totals';

export function MealCard({
  date,
  meal,
  entries,
  yesterday,
  copy,
}: {
  date: string;
  meal: Meal;
  entries: readonly MealEntry[];
  yesterday: readonly MealEntry[];
  copy: (entries: readonly MealEntry[]) => Promise<void>;
}) {
  const { colors, space } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = MEAL_LABELS[meal];
  async function repeat() {
    setBusy(true);
    setError(null);
    try {
      await copy(yesterday);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not copy this meal.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
        <AppText variant="title">{name}</AppText>
        {entries.length ? (
          <AppText variant="title" color="text2">
            {showAmount(dayTotals(entries).amounts.kcal)} kcal
          </AppText>
        ) : null}
      </View>
      {entries.map((entry) => (
        <Pressable
          key={entry.id}
          accessibilityRole="button"
          accessibilityHint="Change or delete this food"
          onPress={() => router.push({ pathname: '/meals/entry', params: { id: entry.id } })}
          style={({ pressed }) => ({
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            borderTopWidth: 1,
            borderTopColor: colors.line,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View style={{ flex: 1 }}>
            <AppText>{entry.name}</AppText>
            <AppText variant="caption" color="text2">
              {entry.quantity === 1 ? '' : `${showAmount(entry.quantity)} x `}
              {entry.serving}
              {entry.source === 'estimate' ? ' · estimated' : ''}
            </AppText>
          </View>
          <AppText color="text2">{showAmount(entry.kcal * entry.quantity)}</AppText>
        </Pressable>
      ))}
      {error ? <AppText color="caution">{error}</AppText> : null}
      <Button
        label={`Add to ${name.toLowerCase()}`}
        variant="secondary"
        onPress={() => router.push({ pathname: '/meals/entry', params: { date, meal } })}
      />
      {!entries.length && yesterday.length ? (
        <Button
          label={`Same ${name.toLowerCase()} as the day before`}
          variant="secondary"
          disabled={busy}
          onPress={() => void repeat()}
        />
      ) : null}
    </Card>
  );
}
