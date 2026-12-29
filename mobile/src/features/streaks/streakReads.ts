import { addDays, localDay } from '../../lib/dates';
import type { Database } from '../../lib/db/database';
import { habitFinished, listHabitDays, readHabitDay, type HabitDay } from '../habit/habitLog';
import { activePlan } from '../plans/logic';
import { listDays, listHabit, listPlans } from '../plans/plans';
import {
  habitStreak,
  trainingStreak,
  type Schedule,
  type Streak,
  type TrainingDay,
} from './streaks';

export type StreakOverview = {
  training: Streak;
  habit: Streak;
  habitIds: string[];
  habitToday: HabitDay | null;
  schedule: Schedule | null;
  trainedToday: boolean;
};

const HABIT_DAYS_READ = 400;

export function readStreaks(
  db: Database,
  userId: string,
  today: string,
  daysPerWeek: number | null,
): Promise<StreakOverview> {
  return db.transaction(async (tx) => {
    const logged = (
      await tx.all<{ date: string; rest: number }>(
        `SELECT local_date AS date, MIN(json_extract(snapshot, '$.restDay')) AS rest FROM workout_sessions
         WHERE user_id = ? AND status = 'completed' AND deleted_at IS NULL GROUP BY local_date`,
        [userId],
      )
    ).map((row): TrainingDay => ({ date: row.date, rest: !!row.rest }));
    const plan = activePlan(await listPlans(tx, userId));
    let schedule: Schedule | null = null;
    if (plan) {
      const changed = await tx.first<{ at: string | null }>(
        'SELECT MAX(updated_at) AS at FROM plan_days WHERE user_id = ? AND plan_id = ?',
        [userId, plan.id],
      );
      const latest = [plan.updatedAt, changed?.at ?? plan.updatedAt].sort().at(-1)!;
      schedule = {
        shape: plan.shape,
        days: await listDays(tx, userId, plan.id),
        changedOn: localDay(new Date(latest)),
      };
    }
    const habitDays = await listHabitDays(tx, userId, addDays(today, -HABIT_DAYS_READ));
    const finished = new Set(habitDays.filter(habitFinished).map((day) => day.date));
    return {
      training: trainingStreak(schedule, logged, today, daysPerWeek),
      habit: habitStreak(finished, today),
      habitIds: await listHabit(tx, userId),
      habitToday: await readHabitDay(tx, userId, today),
      schedule,
      trainedToday: logged.some((day) => day.date === today && !day.rest),
    };
  });
}
