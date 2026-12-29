import { addDays } from '../../lib/dates';
import type { PlanDay, Shape } from '../plans/types';

// Streaks work on calendar days as the phone saw them (YYYY-MM-DD), so travel, daylight saving and
// the server's clock never change them. See D62 for the rules.

export type Schedule = {
  shape: Shape;
  days: Pick<PlanDay, 'weekday' | 'restDay'>[];
  changedOn: string; // The day this schedule last changed. It is not enforced before that.
};
export type TrainingDay = { date: string; rest: boolean };
export type Streak = {
  count: number;
  // The day the streak ends unless something is logged by then. null when there is no streak.
  lastSafeDay: string | null;
};

const none: Streak = { count: 0, lastSafeDay: null };
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const isoWeekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

// How many days may pass between two workouts when no weekday is planned. Someone training three
// times a week gets four days, so a normal week with a weekend off never breaks the streak.
export function allowedGap(daysPerWeek: number | null): number {
  const perWeek = Math.min(7, Math.max(1, daysPerWeek ?? 3));
  return Math.max(3, Math.ceil(7 / perWeek) + 1);
}

export function trainingStreak(
  schedule: Schedule | null,
  logged: readonly TrainingDay[],
  today: string,
  daysPerWeek: number | null,
): Streak {
  const trained = new Set<string>();
  const kept = new Set<string>(); // Days that hold the chain together, rest days included.
  for (const { date, rest } of logged) {
    if (date > today) continue; // A phone clock that ran ahead.
    kept.add(date);
    if (!rest) trained.add(date);
  }
  if (!trained.size) return none;
  const gap = allowedGap(daysPerWeek);
  const planned =
    schedule?.shape === 'weekly'
      ? new Set(schedule.days.flatMap((d) => (d.restDay || !d.weekday ? [] : [d.weekday])))
      : new Set<number>();
  const enforcedFrom = planned.size ? schedule!.changedOn : null;
  const due = (date: string) =>
    enforcedFrom !== null && date >= enforcedFrom && planned.has(isoWeekday(date));

  let count = 0;
  let linkedOn = today; // The latest day the chain is known to reach.
  const first = [...trained].sort()[0]!;
  for (let date = today; date >= first; date = addDays(date, -1)) {
    if (kept.has(date)) {
      if (trained.has(date)) count += 1;
      linkedOn = date;
      continue;
    }
    if (date === today) continue; // Today is not over yet.
    if (due(date)) break;
    // Where weekdays are planned, unplanned days are rest and cost nothing.
    if (enforcedFrom !== null && date >= enforcedFrom) {
      linkedOn = date;
      continue;
    }
    if (daysBetween(date, linkedOn) >= gap) break;
  }
  if (!count) return none;
  return { count, lastSafeDay: lastSafeDay(due, kept, enforcedFrom, today, gap) };
}

function lastSafeDay(
  due: (date: string) => boolean,
  kept: ReadonlySet<string>,
  enforcedFrom: string | null,
  today: string,
  gap: number,
): string {
  if (enforcedFrom === null) return addDays([...kept].sort().at(-1)!, gap);
  let date = kept.has(today) ? addDays(today, 1) : today;
  while (!due(date)) date = addDays(date, 1);
  return date;
}

export function habitStreak(finished: ReadonlySet<string>, today: string): Streak {
  const start = finished.has(today) ? today : addDays(today, -1);
  let count = 0;
  for (let date = start; finished.has(date); date = addDays(date, -1)) count += 1;
  if (!count) return none;
  return { count, lastSafeDay: finished.has(today) ? addDays(today, 1) : today };
}

export const streakLabel = (count: number, thing: 'workout' | 'day') =>
  `${count} ${count === 1 ? thing : `${thing}s`} in a row`;
