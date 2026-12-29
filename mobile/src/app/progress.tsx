import { router } from 'expo-router';
import { useState } from 'react';
import { CheckInCard } from '@/features/coach/CheckInCard';
import { useExerciseLibrary } from '@/features/exercises/useExerciseLibrary';
import { useNutritionProfile } from '@/features/nutrition/useNutrition';
import { BadgesCard } from '@/features/progress/BadgesCard';
import { FoodChart } from '@/features/progress/FoodChart';
import { BarSeries, LineSeries } from '@/features/progress/SeriesCharts';
import { RANGES } from '@/features/progress/series';
import { StrengthChart } from '@/features/progress/StrengthChart';
import {
  CHARTS,
  useProgressData,
  useProgressView,
  type Chart,
  type ProgressView,
} from '@/features/progress/useProgress';
import { useMilestones } from '@/features/progress/useMilestones';
import { useStreaks } from '@/features/streaks/useStreaks';
import { SyncBanner } from '@/features/sync/SyncBanner';
import { formatLoad, formatWeight } from '@/features/weight/units';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CheckRow } from '@/ui/CheckRow';
import { ChipGroup } from '@/ui/ChipGroup';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

const CHART_NAMES: Record<Chart, string> = {
  weight: 'Body weight',
  strength: 'Strength',
  volume: 'Training volume',
  workouts: 'Workouts',
  food: 'Food',
};
const total = (values: readonly { value: number }[]) =>
  values.reduce((sum, { value }) => sum + value, 0);

export default function ProgressScreen() {
  const { view, change } = useProgressView();
  if (!view) return <Screen title="Progress">{null}</Screen>;
  return <Progress view={view} change={change} />;
}

function Progress({
  view,
  change,
}: {
  view: ProgressView;
  change: (patch: Partial<ProgressView>) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const { range, charts } = view;
  const { data, error, retry, today } = useProgressData(range);
  const library = useExerciseLibrary();
  const { profile, depth, targetFor } = useNutritionProfile();
  const { earned } = useMilestones(useStreaks());
  const units = profile?.unitSystem ?? 'metric';
  const nameOf = (id: string) => library.find(id)?.name ?? 'Deleted exercise';
  const target = targetFor(data?.weight.at(-1)?.value ?? null);
  const common = { range, today };
  const show = (chart: Chart) => charts.includes(chart);
  return (
    <Screen title="Progress">
      <SyncBanner />
      <CheckInCard kind="weekly" />
      <ChipGroup
        label="Range"
        value={range}
        clearable={false}
        options={RANGES}
        onChange={(value) => value && change({ range: value })}
      />
      {error ? (
        <>
          <AppText color="caution">{error}</AppText>
          <Button label="Try again" variant="secondary" onPress={retry} />
        </>
      ) : null}
      {!data && !error ? (
        <EmptyState icon="stats-chart-outline" title="Loading" message="Reading your log." />
      ) : null}
      {data ? (
        <>
          <BadgesCard bests={data.bests} earned={earned} nameOf={nameOf} units={units} />
          {show('strength') ? (
            <StrengthChart
              {...common}
              exercises={data.exercises}
              chosenId={view.exerciseId}
              choose={(exerciseId) => change({ exerciseId })}
              nameOf={nameOf}
              units={units}
            />
          ) : null}
          {show('workouts') ? (
            <BarSeries
              {...common}
              key={`workouts/${range}`}
              title="Workouts"
              values={data.workouts}
              combine="sum"
              format={(value) => String(value)}
              headline={(values) =>
                `${values.length} ${values.length === 1 ? 'workout day' : 'workout days'}`
              }
              empty="Finish a workout and it is counted here."
            />
          ) : null}
          {show('volume') ? (
            <BarSeries
              {...common}
              key={`volume/${range}`}
              title="Training volume"
              values={data.volume}
              combine="sum"
              format={(value) => formatLoad(Math.round(value), units)}
              headline={(values) => `${formatLoad(Math.round(total(values)), units)} lifted`}
              empty="Log reps with a weight to see how much you lift."
            />
          ) : null}
          {show('weight') ? (
            <>
              <LineSeries
                {...common}
                key={`weight/${range}`}
                title="Body weight"
                values={data.weight}
                format={(value) => formatWeight(value, units)}
                empty="Weigh in and your line starts here."
              />
              <Button
                label="Log body weight"
                variant="secondary"
                onPress={() => router.push('/weight')}
              />
            </>
          ) : null}
          {show('food') ? (
            <FoodChart
              {...common}
              days={data.nutrition}
              depth={depth}
              target={target?.kind === 'target' ? target.kcal : null}
            />
          ) : null}
        </>
      ) : null}
      <Button
        label={choosing ? 'Done choosing' : 'Choose charts'}
        variant="secondary"
        onPress={() => setChoosing(!choosing)}
      />
      {choosing ? (
        <Card>
          {CHARTS.map((chart) => (
            <CheckRow
              key={chart}
              label={CHART_NAMES[chart]}
              checked={show(chart)}
              onChange={(on) =>
                change({ charts: on ? [...charts, chart] : charts.filter((c) => c !== chart) })
              }
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
