import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import type { UnitSystem } from '../profile/types';
import { formatLoad } from '../weight/units';
import { milestoneTitle, type Milestone } from './milestones';
import type { Best } from './progressReads';
import { shortDate } from './series';

export function Badge({
  icon,
  title,
  detail,
}: {
  icon: 'trophy' | 'ribbon';
  title: string;
  detail?: string;
}) {
  const { colors, radius, space } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.accent2,
        }}
      >
        <Ionicons name={icon} size={18} color={colors.onAccent2} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{title}</AppText>
        {detail ? (
          <AppText variant="caption" color="text2">
            {detail}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

export function BadgesCard({
  bests,
  earned,
  nameOf,
  units,
}: {
  bests: readonly Best[];
  earned: readonly Milestone[];
  nameOf: (exerciseId: string) => string;
  units: UnitSystem;
}) {
  // Only the biggest of each kind: "50 workouts" already says the first one happened.
  const top = (['workouts', 'streak', 'habit'] as const).flatMap((kind) => {
    const last = earned.filter((milestone) => milestone.kind === kind).at(-1);
    return last ? [last] : [];
  });
  return (
    <Card>
      <AppText variant="label" color="text2">
        Records and badges
      </AppText>
      {!bests.length && !top.length ? (
        <AppText color="text2">
          Beat an earlier session and your record shows up here. Your first badge comes with your
          first workout.
        </AppText>
      ) : null}
      {bests.map((best) => (
        <Badge
          key={best.exerciseId}
          icon="trophy"
          title={nameOf(best.exerciseId)}
          detail={`${formatLoad(best.weight, units)} for ${best.reps} on ${shortDate(best.date)}`}
        />
      ))}
      {top.map((milestone) => (
        <Badge key={milestone.key} icon="ribbon" title={milestoneTitle(milestone)} />
      ))}
    </Card>
  );
}
