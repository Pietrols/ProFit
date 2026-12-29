import type { Database } from '../../lib/db/database';
import { listEntries } from '../nutrition/foods';
import { readStreaks } from '../streaks/streakReads';
import type { ReminderState } from './planReminders';

export async function readReminderState(
  db: Database,
  userId: string,
  today: string,
  { daysPerWeek, coachOn }: { daysPerWeek: number | null; coachOn: boolean },
): Promise<ReminderState> {
  const { schedule, trainedToday, training, habit } = await readStreaks(
    db,
    userId,
    today,
    daysPerWeek,
  );
  const meals = await listEntries(db, userId, today);
  return { coachOn, schedule, trainedToday, training, habit, mealsToday: meals.length > 0 };
}
