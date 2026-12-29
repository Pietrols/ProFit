import { useState } from 'react';
import { BarChart } from '@/ui/charts/BarChart';
import { LineChart } from '@/ui/charts/LineChart';
import { ChartCard } from './ChartCard';
import {
  bars as toBars,
  buckets,
  change,
  line,
  rangeDates,
  scale,
  shortDate,
  type DayValue,
  type Range,
} from './series';

type Common = {
  title: string;
  values: readonly DayValue[];
  range: Range;
  today: string;
  empty: string;
  format: (value: number) => string;
};

export function BarSeries({
  title,
  values,
  range,
  today,
  empty,
  format,
  combine,
  headline,
  target = null,
}: Common & {
  combine: 'sum' | 'mean';
  headline: (values: readonly DayValue[]) => string;
  target?: number | null;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const bars = toBars(buckets(range, today), values, combine);
  const filled = bars.filter((bar) => bar.value !== null);
  const { max } = scale([...filled.map((bar) => bar.value!), target ?? 0], true);
  const chosen = bars.find((bar) => bar.from === picked && bar.value !== null);
  const span = (from: string, to: string) =>
    from === to ? shortDate(from) : `${shortDate(from)} to ${shortDate(to > today ? today : to)}`;
  return (
    <ChartCard
      title={title}
      empty={empty}
      headline={filled.length ? (chosen ? format(chosen.value!) : headline(values)) : null}
      detail={
        chosen
          ? span(chosen.from, chosen.to)
          : target
            ? `Line: your target, ${format(target)}`
            : 'Tap a bar for its number.'
      }
    >
      <BarChart
        bars={bars.map((bar) => ({ key: bar.from, value: bar.value }))}
        max={max}
        maxLabel={format(max)}
        target={target}
        selected={chosen?.from ?? null}
        select={(key) => setPicked(key === picked ? null : key)}
        first={bars[0]!.label}
        last={range === 'quarter' ? 'This week' : bars.at(-1)!.label}
        summary={`${title}. ${filled.map((bar) => `${bar.label} ${format(bar.value!)}`).join(', ')}`}
      />
    </ChartCard>
  );
}

// A move too small to show in the chart's own units reads as no change, not as "0.0 kg".
function trendWords(moved: number, format: (value: number) => string): string {
  const size = format(Math.abs(moved));
  if (size === format(0)) return 'No change';
  return `${moved > 0 ? '+' : '-'}${size}`;
}

export function LineSeries({ title, values, range, today, empty, format }: Common) {
  const [picked, setPicked] = useState<string | null>(null);
  const { from, to } = rangeDates(range, today);
  const points = line(values, from, to);
  const { min, max } = scale(
    points.map((point) => point.value),
    false,
  );
  const latest = points.at(-1);
  const chosen = points.find((point) => point.date === picked) ?? latest;
  const moved = change(points);
  const trend =
    moved === null || !latest
      ? 'One result so far. The next one starts the line.'
      : `${trendWords(moved, format)} since ${shortDate(points[0]!.date)}`;
  return (
    <ChartCard
      title={title}
      empty={empty}
      headline={chosen ? format(chosen.value) : null}
      detail={chosen && chosen !== latest ? shortDate(chosen.date) : trend}
    >
      <LineChart
        points={points.map((point) => ({ key: point.date, x: point.x, value: point.value }))}
        min={min}
        max={max}
        minLabel={format(min)}
        maxLabel={format(max)}
        selected={chosen && chosen !== latest ? chosen.date : null}
        select={(key) => setPicked(key === picked ? null : key)}
        first={shortDate(from)}
        last={shortDate(to)}
        summary={
          latest
            ? `${title}. Latest ${format(latest.value)}. ${trend}. ${points.length} results.`
            : title
        }
      />
    </ChartCard>
  );
}
