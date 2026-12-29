import { jsonSetting } from '../../lib/storage/jsonSetting';

// Reminders ring on this phone, so their settings stay on this phone, one set per account.

export type ReminderKind = 'workout' | 'meals' | 'streak' | 'weekly' | 'coach';
export type ReminderSettings = {
  workout: { on: boolean; time: string; days: number[] }; // Monday 1 to Sunday 7
  meals: { on: boolean; time: string };
  streak: { on: boolean; time: string };
  weekly: { on: boolean; time: string; day: number };
  coach: { on: boolean; time: string };
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  workout: { on: false, time: '17:00', days: [1, 2, 3, 4, 5, 6, 7] },
  meals: { on: false, time: '20:00' },
  streak: { on: false, time: '18:30' },
  weekly: { on: false, time: '18:00', day: 7 },
  coach: { on: false, time: '19:00' },
};

export const validClock = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

// Accepts what people type: "7:30", "0730", "19.05", "7". Returns HH:MM or null.
export function readClock(text: string): string | null {
  const match = /^(\d{1,2})(?:[:.h ]?(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const value = `${match[1]!.padStart(2, '0')}:${match[2] ?? '00'}`;
  return validClock(value) ? value : null;
}

const weekday = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7;
const entry = (value: unknown): value is { on: boolean; time: string } & Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { on?: unknown }).on === 'boolean' &&
  validClock((value as { time?: unknown }).time);

export function validReminders(value: unknown): value is ReminderSettings {
  if (typeof value !== 'object' || value === null) return false;
  const { workout, meals, streak, weekly, coach } = value as Record<ReminderKind, unknown>;
  return (
    entry(workout) &&
    Array.isArray(workout.days) &&
    workout.days.length <= 7 &&
    workout.days.every(weekday) &&
    entry(meals) &&
    entry(streak) &&
    entry(weekly) &&
    weekday(weekly.day) &&
    entry(coach)
  );
}

export const reminderSetting = (store: Parameters<typeof jsonSetting>[0], userId: string) =>
  jsonSetting(store, `profit.reminders.${userId}`, DEFAULT_REMINDERS, validReminders);
