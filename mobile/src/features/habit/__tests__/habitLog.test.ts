import { expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import { habitFinished, listHabitDays, readHabitDay, setHabitDone } from '../habitLog';

const user = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const now = new Date('2026-10-09T09:00:00Z');
const today = '2026-10-09';

it('ticks and unticks one day, and is finished only when everything is done', async () => {
  const db = await testDatabase();
  const habit = ['Plank', 'Bodyweight_Squat'];
  const tick = (id: string, done: boolean) => setHabitDone(db, user, today, habit, id, done, now);
  await Promise.all([tick('Plank', true), tick('Bodyweight_Squat', true)]);
  expect(await readHabitDay(db, user, today)).toEqual({
    date: today,
    targetIds: habit,
    doneIds: habit,
  });
  expect(habitFinished((await readHabitDay(db, user, today))!)).toBe(true);
  await tick('Plank', false);
  expect(habitFinished((await readHabitDay(db, user, today))!)).toBe(false);
  expect(await readHabitDay(db, other, today)).toBeNull();
  await expect(tick('Barbell_Squat', true)).rejects.toThrow('not in your daily habit');
});

it('keeps a finished day finished after the habit changes', async () => {
  const db = await testDatabase();
  await setHabitDone(db, user, '2026-10-08', ['Plank'], 'Plank', true, now);
  await setHabitDone(db, user, today, ['Plank', 'Lunge'], 'Plank', true, now);
  const days = await listHabitDays(db, user, '2026-10-01');
  expect(days.map((day) => [day.date, habitFinished(day)])).toEqual([
    [today, false],
    ['2026-10-08', true],
  ]);
  expect(await listHabitDays(db, user, today)).toHaveLength(1);
});
