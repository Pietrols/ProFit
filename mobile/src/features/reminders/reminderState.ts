import type { Database } from '../../lib/db/database';
import { readStreaks } from '../streaks/streakReads';
import type { ReminderState } from './planReminders';

export async function readReminderState(
  db: Database,
  userId: string,
  today: string,
  daysPerWeek: number | null,
): Promise<ReminderState> {
  const { schedule, trainedToday, training, habit } = await readStreaks(
    db,
    userId,
    today,
    daysPerWeek,
  );
  return { schedule, trainedToday, training, habit, mealsToday: false };
}
