import { addDays } from '../../lib/dates';
import { daysBetween } from '../streaks/streaks';

// Turns daily values into what a chart draws. A slot with nothing logged is null: an empty week
// must look empty, not like a week of zeros.

export type Range = 'week' | 'month' | 'quarter' | 'year';
export const RANGES: { value: Range; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: '3 months' },
  { value: 'year', label: 'Year' },
];
export type DayValue = { date: string; value: number };
export type Bucket = { from: string; to: string; label: string };
export type Bar = Bucket & { value: number | null };

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1]!;
export const shortDate = (day: string) => `${Number(day.slice(8))} ${monthName(day)}`;

export function buckets(range: Range, today: string): Bucket[] {
  if (range === 'week' || range === 'month') {
    const count = range === 'week' ? 7 : 30;
    return Array.from({ length: count }, (_, index) => {
      const day = addDays(today, index - count + 1);
      const weekday = WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]!;
      return { from: day, to: day, label: range === 'week' ? weekday : shortDate(day) };
    });
  }
  if (range === 'quarter')
    return Array.from({ length: 13 }, (_, index) => {
      const to = addDays(today, (index - 12) * 7);
      const from = addDays(to, -6);
      return { from, to, label: shortDate(from) };
    });
  const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  return Array.from({ length: 12 }, (_, index) => {
    const at = year * 12 + month - 1 + index - 11;
    const first = (n: number) =>
      `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}-01`;
    return { from: first(at), to: addDays(first(at + 1), -1), label: monthName(first(at)) };
  });
}

export function rangeDates(range: Range, today: string) {
  return { from: buckets(range, today)[0]!.from, to: today };
}

export function bars(
  slots: readonly Bucket[],
  values: readonly DayValue[],
  combine: 'sum' | 'mean',
): Bar[] {
  return slots.map((slot) => {
    const inside = values.filter(({ date }) => date >= slot.from && date <= slot.to);
    if (!inside.length) return { ...slot, value: null };
    const sum = inside.reduce((total, { value }) => total + value, 0);
    return { ...slot, value: combine === 'sum' ? sum : sum / inside.length };
  });
}

export type LinePoint = DayValue & { x: number }; // x runs from 0 to 1 across the range.

export function line(values: readonly DayValue[], from: string, to: string): LinePoint[] {
  const span = Math.max(1, daysBetween(from, to));
  return values
    .filter(({ date }) => date >= from && date <= to)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((point) => ({ ...point, x: daysBetween(from, point.date) / span }));
}

// Round axis ends that are easy to read: 1, 2, 2.5 or 5 times a power of ten.
export function scale(values: readonly number[], fromZero: boolean): { min: number; max: number } {
  if (!values.length) return { min: 0, max: 1 };
  const low = fromZero ? 0 : Math.min(...values);
  const high = Math.max(...values);
  const spread = high - low || Math.abs(high) * 0.1 || 1;
  const size = 10 ** Math.floor(Math.log10(spread));
  const step = size * [0.25, 0.5, 1, 2, 2.5].find((part) => spread / (size * part) <= 4)!;
  const round = (value: number) => Number(value.toPrecision(12));
  const min = fromZero ? 0 : round(Math.floor(low / step) * step);
  let max = round(Math.ceil(high / step) * step);
  if (max <= min) max = round(min + step);
  return { min, max };
}

export function change(points: readonly DayValue[]): number | null {
  return points.length > 1 ? points.at(-1)!.value - points[0]!.value : null;
}
