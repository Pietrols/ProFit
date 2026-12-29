import { expect, it } from 'vitest';
import { calendarRange, calendarWeeks, shiftMonth } from '../calendar';
import { EMPTY_FOOD, foodForm, readFood } from '../foodForm';
import { validateFood } from '../model';

it('draws whole weeks from Monday', () => {
  expect(calendarRange('2026-10')).toEqual({ from: '2026-09-28', to: '2026-11-01' });
  expect(calendarRange('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
});

it('colours finished days and leaves today and empty days alone', () => {
  const day = (date: string, kcal: number) => ({ date, kcal, proteinG: 0, carbsG: 0, fatG: 0 });
  const logged = [day('2026-10-06', 2050), day('2026-10-07', 1650), day('2026-10-08', 400)];
  const weeks = calendarWeeks('2026-10', logged, 2000, '2026-10-08');
  expect(weeks).toHaveLength(5);
  expect(weeks.every((week) => week.length === 7)).toBe(true);
  const days = new Map(weeks.flat().map((entry) => [entry.date, entry]));
  expect(days.get('2026-10-06')?.status).toBe('onTarget');
  expect(days.get('2026-10-07')?.status).toBe('close');
  expect(days.get('2026-10-08')?.status).toBe('inProgress');
  expect(days.get('2026-10-05')).toMatchObject({ kcal: null, status: 'none', inMonth: true });
  expect(days.get('2026-09-30')?.inMonth).toBe(false);
});

it('keeps exact stored nutrients that were not edited, and empty boxes unknown', () => {
  const food = {
    name: 'Rice',
    serving: '1 cup',
    kcal: 205.456,
    proteinG: 4.27,
    carbsG: 44.5,
    fatG: null,
    fibreG: null,
    sodiumMg: null,
  };
  const form = foodForm(food);
  expect(form).toMatchObject({ kcal: '205.5', proteinG: '4.3', fatG: '' });
  expect(readFood(form, food)).toEqual(food);
  expect(readFood({ ...form, kcal: '210,5', carbsG: '' }, food)).toMatchObject({
    kcal: 210.5,
    carbsG: null,
    proteinG: 4.27,
  });
  expect(validateFood(readFood({ ...EMPTY_FOOD, name: 'Tea' }))).toContain('Calories');
});
