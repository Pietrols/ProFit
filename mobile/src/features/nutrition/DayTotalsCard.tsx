import { router } from 'expo-router';
import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Meter } from '@/ui/Meter';
import type { NutritionDepth } from '../profile/types';
import { nutrientsFor, type MealEntry } from './model';
import type { CalorieTarget, MacroTargets } from './targets';
import {
  dayStatus,
  dayTotals,
  remainingText,
  showAmount,
  STATUS_WORDS,
  type DayStatus,
} from './totals';

// Never red: on target is teal, close is amber, away from target is a quiet neutral.
export const STATUS_COLORS: Record<DayStatus, keyof ColorTokens> = {
  none: 'text2',
  inProgress: 'accent2',
  onTarget: 'accent2',
  close: 'caution',
  wellOff: 'text2',
};

export function DayTotalsCard({
  entries,
  depth,
  target,
  macros,
  finished,
}: {
  entries: readonly MealEntry[];
  depth: NutritionDepth;
  target: CalorieTarget | null;
  macros: MacroTargets | null;
  finished: boolean;
}) {
  const { space } = useAppTheme();
  const { amounts, incomplete } = dayTotals(entries);
  const goal = target?.kind === 'target' ? target.kcal : null;
  const status = dayStatus(amounts.kcal, entries.length > 0, goal, finished);
  const kcal = showAmount(amounts.kcal);
  const others = nutrientsFor(depth).filter(({ key }) => key !== 'kcal');
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
        <AppText variant="display">{kcal}</AppText>
        <AppText color="text2">{goal ? `of ${goal} kcal` : 'kcal'}</AppText>
      </View>
      {goal ? (
        <>
          <Meter
            value={amounts.kcal}
            max={goal}
            color={STATUS_COLORS[status]}
            label={`${kcal} of ${goal} calories`}
          />
          <AppText color={status === 'close' ? 'caution' : 'text2'}>
            {entries.length
              ? `${remainingText(amounts.kcal, goal)} · ${STATUS_WORDS[status]}`
              : 'Nothing logged yet'}
          </AppText>
        </>
      ) : null}
      {others.map(({ key, label, unit }) => {
        const wanted = macros && key in macros ? macros[key as keyof MacroTargets] : null;
        return (
          <View key={key} style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText>{label}</AppText>
              <AppText color="text2">
                {incomplete.includes(key) ? 'at least ' : ''}
                {showAmount(amounts[key])}
                {wanted ? ` of ${wanted}` : ''} {unit}
              </AppText>
            </View>
            {wanted ? (
              <Meter
                value={amounts[key]}
                max={wanted}
                height={6}
                label={`${showAmount(amounts[key])} of ${wanted} ${unit} ${label.toLowerCase()}`}
              />
            ) : null}
          </View>
        );
      })}
      <TargetNote target={target} />
    </Card>
  );
}

function TargetNote({ target }: { target: CalorieTarget | null }) {
  if (target?.kind === 'missing')
    return (
      <>
        <AppText color="text2">
          Add your {joinWords(target.missing)} to get a daily target, or set your own.
        </AppText>
        <Button
          label={target.missing.every((item) => item === 'weight') ? 'Log weight' : 'Add details'}
          variant="secondary"
          onPress={() =>
            router.push(
              target.missing.every((item) => item === 'weight') ? '/progress' : '/profile',
            )
          }
        />
      </>
    );
  if (target?.kind === 'underage')
    return (
      <AppText color="text2">
        ProFit does not set calorie targets for anyone under 18. Eating enough matters while you are
        growing.
      </AppText>
    );
  return null;
}

const joinWords = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
