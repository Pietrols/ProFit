import { expect, it } from 'vitest';
import { nutrientsFor, validateEntry, validateFood, type EntryInput } from '../model';
import { dayStatus, dayTotals, remainingText } from '../totals';

const rice: EntryInput = {
  name: 'Rice',
  serving: '1 cup',
  kcal: 200,
  proteinG: 4,
  carbsG: 45,
  fatG: 0.4,
  fibreG: null,
  sodiumMg: null,
  date: '2026-10-08',
  meal: 'lunch',
  quantity: 1.5,
  usualFoodId: null,
  source: 'manual',
};

it('multiplies by the amount eaten and admits what it does not know', () => {
  const egg = { ...rice, kcal: 70, proteinG: 6, fibreG: 0, quantity: 2 };
  const { amounts, incomplete } = dayTotals([rice, egg]);
  expect(amounts).toMatchObject({ kcal: 440, proteinG: 18, fibreG: 0 });
  expect(incomplete).toEqual(['fibreG', 'sodiumMg']);
  expect(dayTotals([]).incomplete).toEqual([]);
});

it('names a finished day by its distance from the target, over or under', () => {
  const finished = (kcal: number) => dayStatus(kcal, true, 2000, true);
  expect([1800, 2200, 1799, 2400, 1600, 2401, 900].map(finished)).toEqual([
    'onTarget',
    'onTarget',
    'close',
    'close',
    'close',
    'wellOff',
    'wellOff',
  ]);
  expect(dayStatus(0, false, 2000, true)).toBe('none');
  expect(dayStatus(1500, true, null, true)).toBe('none');
});

it('never judges today for food not eaten yet', () => {
  expect(dayStatus(600, true, 2000, false)).toBe('inProgress');
  expect(dayStatus(2300, true, 2000, false)).toBe('close');
  expect(remainingText(600, 2000)).toBe('1400 kcal left');
  expect(remainingText(2150, 2000)).toBe('150 kcal over');
});

it('shows more nutrients as the depth grows', () => {
  expect(nutrientsFor('simple').map((n) => n.key)).toEqual(['kcal']);
  expect(nutrientsFor('standard')).toHaveLength(4);
  expect(nutrientsFor('detailed')).toHaveLength(6);
});

it('explains what is wrong with a food', () => {
  expect(validateFood(rice)).toBeNull();
  expect(validateFood({ ...rice, name: ' ' })).toContain('name');
  expect(validateFood({ ...rice, serving: '' })).toContain('serving');
  expect(validateFood({ ...rice, kcal: Number.NaN })).toContain('Calories');
  expect(validateEntry({ ...rice, quantity: 0 })).toContain('amount');
});
