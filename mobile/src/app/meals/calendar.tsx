import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  calendarRange,
  calendarWeeks,
  monthOf,
  shiftMonth,
  type CalendarDay,
} from '@/features/nutrition/calendar';
import { STATUS_COLORS } from '@/features/nutrition/DayTotalsCard';
import { showAmount, STATUS_WORDS, type DayStatus } from '@/features/nutrition/totals';
import { useNutritionProfile, useNutritionRange } from '@/features/nutrition/useNutrition';
import { formatDay, localDay, parseDay } from '@/lib/dates';
import { useAppTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const LEGEND: DayStatus[] = ['onTarget', 'close', 'wellOff'];

export default function FoodCalendarScreen() {
  const { space } = useAppTheme();
  const today = localDay(new Date());
  const [month, setMonth] = useState(monthOf(today));
  const { from, to } = calendarRange(month);
  const { data, error } = useNutritionRange(from, to);
  const { targetFor } = useNutritionProfile();
  const target = targetFor(data?.weightKg ?? null);
  const goal = target?.kind === 'target' ? target.kcal : null;
  const title = parseDay(`${month}-01`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
  return (
    <Screen title="Calendar">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Button
          label="‹"
          accessibilityLabel="Month before"
          variant="secondary"
          onPress={() => setMonth(shiftMonth(month, -1))}
        />
        <AppText variant="title" accessibilityLiveRegion="polite">
          {title}
        </AppText>
        <Button
          label="›"
          accessibilityLabel="Month after"
          variant="secondary"
          disabled={month >= monthOf(today)}
          onPress={() => setMonth(shiftMonth(month, 1))}
        />
      </View>
      {error ? <AppText color="caution">{error}</AppText> : null}
      <Card style={{ gap: space.xs, padding: space.sm }}>
        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((label, index) => (
            <AppText
              key={index}
              variant="label"
              color="text2"
              style={{ flex: 1, textAlign: 'center' }}
            >
              {label}
            </AppText>
          ))}
        </View>
        {calendarWeeks(month, data?.days ?? [], goal, today).map((week) => (
          <View key={week[0]!.date} style={{ flexDirection: 'row', gap: 2 }}>
            {week.map((day) => (
              <DayCell key={day.date} day={day} today={today} />
            ))}
          </View>
        ))}
      </Card>
      {goal ? (
        <Card>
          <AppText color="text2">Your target now is {goal} kcal a day.</AppText>
          {LEGEND.map((status) => (
            <View
              key={status}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}
            >
              <StatusDot status={status} />
              <AppText>{STATUS_WORDS[status]}</AppText>
            </View>
          ))}
        </Card>
      ) : (
        <AppText color="text2">Days are marked once you have a daily calorie target.</AppText>
      )}
    </Screen>
  );
}

// Shape carries the meaning as well as colour: full, half-height and a thin line.
function StatusDot({ status }: { status: DayStatus }) {
  const { colors, radius } = useAppTheme();
  const height = { onTarget: 10, close: 6, wellOff: 3, inProgress: 3, none: 0 }[status];
  return (
    <View style={{ width: 18, height: 10, justifyContent: 'center' }}>
      <View
        style={{
          height,
          borderRadius: radius.pill,
          backgroundColor: colors[STATUS_COLORS[status]],
        }}
      />
    </View>
  );
}

function DayCell({ day, today }: { day: CalendarDay; today: string }) {
  const { colors, radius } = useAppTheme();
  const future = day.date > today;
  const spoken =
    day.kcal === null
      ? 'nothing logged'
      : `${showAmount(day.kcal)} calories${day.status === 'none' ? '' : `, ${STATUS_WORDS[day.status]}`}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatDay(day.date, today)}, ${spoken}`}
      disabled={future}
      onPress={() => router.navigate({ pathname: '/food', params: { date: day.date } })}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: touchTarget + 8,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: day.date === today ? colors.accent : 'transparent',
        backgroundColor: pressed ? colors.surface2 : 'transparent',
        opacity: day.inMonth && !future ? 1 : 0.4,
      })}
    >
      <AppText variant="bodyStrong">{Number(day.date.slice(8))}</AppText>
      <StatusDot status={day.status} />
    </Pressable>
  );
}
