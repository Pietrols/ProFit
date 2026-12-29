import { addDays } from '../../lib/dates';
import { isoWeekday } from '../streaks/streaks';
import type { DayNutrition } from './foods';
import { dayStatus, type DayStatus } from './totals';

export type CalendarDay = {
  date: string;
  inMonth: boolean;
  kcal: number | null;
  status: DayStatus;
};

export const monthOf = (day: string) => day.slice(0, 7);
export const firstDay = (month: string) => `${month}-01`;
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  const index = year! * 12 + number! - 1 + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

// Whole weeks from Monday, so every month draws as full rows.
export function calendarRange(month: string): { from: string; to: string } {
  const first = firstDay(month);
  const last = addDays(firstDay(shiftMonth(month, 1)), -1);
  return { from: addDays(first, 1 - isoWeekday(first)), to: addDays(last, 7 - isoWeekday(last)) };
}

export function calendarWeeks(
  month: string,
  logged: readonly DayNutrition[],
  target: number | null,
  today: string,
): CalendarDay[][] {
  const byDate = new Map(logged.map((day) => [day.date, day.kcal]));
  const { from, to } = calendarRange(month);
  const weeks: CalendarDay[][] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const kcal = byDate.get(date) ?? null;
    if (isoWeekday(date) === 1) weeks.push([]);
    weeks.at(-1)!.push({
      date,
      inMonth: monthOf(date) === month,
      kcal,
      status: dayStatus(kcal ?? 0, kcal !== null, target, date < today),
    });
  }
  return weeks;
}
