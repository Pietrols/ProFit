import { useState } from 'react';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { ChipGroup } from '@/ui/ChipGroup';
import type { UnitSystem } from '../profile/types';
import { formatLoad } from '../weight/units';
import type { StrengthMetric, TrainedExercise } from './progressReads';
import { LineSeries } from './SeriesCharts';
import type { Range } from './series';
import { useStrength } from './useProgress';

const SHOWN_FIRST = 5;
const MEASURES: Record<StrengthMetric, string> = {
  oneRepMax: 'estimated best single',
  reps: 'most reps',
  time: 'longest time',
};

export function StrengthChart({
  exercises,
  chosenId,
  choose,
  nameOf,
  range,
  today,
  units,
}: {
  exercises: readonly TrainedExercise[];
  chosenId: string | null;
  choose: (exerciseId: string) => void;
  nameOf: (exerciseId: string) => string;
  range: Range;
  today: string;
  units: UnitSystem;
}) {
  const [all, setAll] = useState(false);
  const chosen = exercises.find((row) => row.exerciseId === chosenId) ?? exercises[0] ?? null;
  const { data, error } = useStrength(chosen, range);
  const metric = chosen?.metric ?? 'oneRepMax';
  const format = (value: number) => {
    if (metric === 'oneRepMax') return formatLoad(Math.round(value * 10) / 10, units);
    return `${Math.round(value)} ${metric === 'reps' ? 'reps' : 's'}`;
  };
  const listed = all
    ? exercises
    : [...new Set([chosen, ...exercises.slice(0, SHOWN_FIRST)])].filter((row) => row !== null);
  return (
    <>
      {error ? <AppText color="caution">{error}</AppText> : null}
      <LineSeries
        key={`${chosen?.exerciseId}/${range}`}
        title={chosen ? `${nameOf(chosen.exerciseId)}: ${MEASURES[metric]}` : 'Strength'}
        values={data ?? []}
        range={range}
        today={today}
        format={format}
        empty={
          chosen
            ? 'Not trained in this range. Pick a longer range or another exercise.'
            : 'Finish a workout with reps and weight to start this chart.'
        }
      />
      {exercises.length > 1 ? (
        <ChipGroup
          label="Exercise"
          value={chosen?.exerciseId ?? null}
          clearable={false}
          options={listed.map(({ exerciseId }) => ({
            value: exerciseId,
            label: nameOf(exerciseId),
          }))}
          onChange={(value) => value && choose(value)}
        />
      ) : null}
      {!all && exercises.length > listed.length ? (
        <Button label="All my exercises" variant="secondary" onPress={() => setAll(true)} />
      ) : null}
    </>
  );
}
