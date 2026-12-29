import { useState } from 'react';
import { ChipGroup } from '@/ui/ChipGroup';
import type { DayNutrition } from '../nutrition/foods';
import type { NutritionDepth } from '../profile/types';
import { BarSeries } from './SeriesCharts';
import type { Range } from './series';

type Nutrient = 'kcal' | 'proteinG' | 'carbsG' | 'fatG';
const OPTIONS: { value: Nutrient; label: string; unit: string }[] = [
  { value: 'kcal', label: 'Calories', unit: 'kcal' },
  { value: 'proteinG', label: 'Protein', unit: 'g' },
  { value: 'carbsG', label: 'Carbs', unit: 'g' },
  { value: 'fatG', label: 'Fat', unit: 'g' },
];

export function FoodChart({
  days,
  range,
  today,
  depth,
  target,
}: {
  days: readonly DayNutrition[];
  range: Range;
  today: string;
  depth: NutritionDepth;
  target: number | null;
}) {
  const [nutrient, setNutrient] = useState<Nutrient>('kcal');
  const { label, unit } = OPTIONS.find((option) => option.value === nutrient)!;
  const format = (value: number) => `${Math.round(value)} ${unit}`;
  return (
    <>
      <BarSeries
        key={`${nutrient}/${range}`}
        title={`Food: ${label.toLowerCase()} a day`}
        values={days.map((day) => ({ date: day.date, value: day[nutrient] }))}
        range={range}
        today={today}
        combine="mean"
        format={format}
        target={nutrient === 'kcal' ? target : null}
        headline={(values) =>
          `${format(values.reduce((sum, day) => sum + day.value, 0) / values.length)} on average`
        }
        empty="Log meals in Food to see your days here."
      />
      {depth !== 'simple' && days.length ? (
        <ChipGroup
          label="Show"
          value={nutrient}
          clearable={false}
          options={OPTIONS}
          onChange={(value) => value && setNutrient(value)}
        />
      ) : null}
    </>
  );
}
