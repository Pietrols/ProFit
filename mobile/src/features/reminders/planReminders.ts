import { addDays, localDay, parseDay } from '../../lib/dates';
import { isoWeekday, streakLabel, type Schedule, type Streak } from '../streaks/streaks';
import type { ReminderKind, ReminderSettings } from './reminderSettings';

// The exact notifications to have waiting on the phone. Anything that makes a reminder pointless
// (training, logging a meal) happens inside the app, and that plans the list again.

export const DAYS_PLANNED = 7;
const STREAK_WORTH_SAVING = 2;

export type ReminderState = {
  schedule: Schedule | null;
  trainedToday: boolean;
  mealsToday: boolean;
  coachOn: boolean;
  training: Streak;
  habit: Streak;
};
export type Reminder = {
  key: string; // Kind and day: the same reminder always has the same key.
  kind: ReminderKind;
  at: number;
  title: string;
  body: string;
};

function clockOn(day: string, time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  const date = parseDay(day);
  date.setHours(hours!, minutes!, 0, 0);
  return date.getTime();
}

export function planReminders(
  settings: ReminderSettings,
  state: ReminderState,
  now: Date,
): Reminder[] {
  const today = localDay(now);
  const days = Array.from({ length: DAYS_PLANNED }, (_, index) => addDays(today, index));
  const reminders: Reminder[] = [];
  const add = (kind: ReminderKind, day: string, time: string, title: string, body: string) => {
    const at = clockOn(day, time);
    if (at > now.getTime()) reminders.push({ key: `${kind}/${day}`, kind, at, title, body });
  };

  if (settings.workout.on) {
    const trainingDays = plannedWeekdays(state.schedule) ?? settings.workout.days;
    for (const day of days) {
      if (day === today && state.trainedToday) continue;
      if (trainingDays.includes(isoWeekday(day)))
        add(
          'workout',
          day,
          settings.workout.time,
          'Time to train',
          'Your next session is ready in ProFit.',
        );
    }
  }
  if (settings.meals.on)
    for (const day of days) {
      if (day === today && state.mealsToday) continue;
      add('meals', day, settings.meals.time, 'Log your meals', 'Nothing is logged for today yet.');
    }
  if (settings.streak.on)
    for (const day of days) {
      const body = streakWarning(state, day);
      if (body) add('streak', day, settings.streak.time, 'Keep your streak', body);
    }
  if (settings.weekly.on)
    for (const day of days)
      if (isoWeekday(day) === settings.weekly.day)
        add(
          'weekly',
          day,
          settings.weekly.time,
          'Your week in ProFit',
          'See what you trained and logged this week.',
        );
  if (settings.coach.on && state.coachOn)
    for (const day of days)
      add(
        'coach',
        day,
        settings.coach.time,
        'Coach check-in',
        'Ask the coach how your training is going.',
      );
  return reminders.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
}

// A weekly plan already says which days are for training. null means the user's own choice applies.
export function plannedWeekdays(schedule: Schedule | null): number[] | null {
  if (schedule?.shape !== 'weekly') return null;
  const planned = schedule.days.flatMap((day) =>
    day.restDay || !day.weekday ? [] : [day.weekday],
  );
  return planned.length ? planned : null;
}

function streakWarning({ training, habit }: ReminderState, day: string): string | null {
  const ending = (streak: Streak) =>
    streak.count >= STREAK_WORTH_SAVING && streak.lastSafeDay === day;
  const parts = [
    ending(training) ? `Train today to keep ${streakLabel(training.count, 'workout')}.` : null,
    ending(habit) ? `Finish your daily habit to keep ${streakLabel(habit.count, 'day')}.` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}
