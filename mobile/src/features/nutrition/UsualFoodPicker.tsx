import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { SearchField } from '@/ui/SearchField';
import type { UsualFood } from './model';
import { showAmount } from './totals';

export function UsualFoodPicker({
  foods,
  choose,
}: {
  foods: readonly UsualFood[];
  choose: (food: UsualFood) => void;
}) {
  const { colors, space } = useAppTheme();
  const [query, setQuery] = useState('');
  if (!foods.length)
    return (
      <EmptyState
        icon="restaurant-outline"
        title="No usual foods yet"
        message="Log a new food and keep it. Next time it is one tap."
      />
    );
  const wanted = query.trim().toLowerCase();
  const shown = foods.filter((food) => food.name.toLowerCase().includes(wanted));
  return (
    <>
      <SearchField
        label="Search usual foods"
        value={query}
        onChangeText={setQuery}
        placeholder="Search your usual foods"
      />
      <Card style={{ gap: 0, paddingVertical: space.sm }}>
        <AppText variant="label" color="text2" style={{ paddingVertical: space.sm }}>
          Usual foods
        </AppText>
        {shown.length ? null : <AppText color="text2">Nothing matches that name.</AppText>}
        {shown.map((food) => (
          <Pressable
            key={food.id}
            accessibilityRole="button"
            accessibilityLabel={`${food.name}, ${food.serving}, ${showAmount(food.kcal)} calories`}
            onPress={() => choose(food)}
            style={({ pressed }) => ({
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              borderTopWidth: 1,
              borderTopColor: colors.line,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{food.name}</AppText>
              <AppText variant="caption" color="text2">
                {food.serving}
              </AppText>
            </View>
            <AppText color="text2">{showAmount(food.kcal)} kcal</AppText>
          </Pressable>
        ))}
      </Card>
    </>
  );
}
