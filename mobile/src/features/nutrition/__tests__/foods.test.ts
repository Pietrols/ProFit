import { expect, it } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import {
  addWater,
  copyMeal,
  deleteEntry,
  deleteUsualFood,
  getEntry,
  listDayNutrition,
  listEntries,
  listUsualFoods,
  readWater,
  saveEntry,
  saveUsualFood,
} from '../foods';
import type { EntryInput } from '../model';

const user = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const at = (hour: number) => new Date(Date.UTC(2026, 9, 8, hour));
const day = '2026-10-08';
const rice = {
  name: 'Rice',
  serving: '1 cup',
  kcal: 200,
  proteinG: 4,
  carbsG: 45,
  fatG: null,
  fibreG: null,
  sodiumMg: null,
};
const entry = (patch: Partial<EntryInput> = {}): EntryInput => ({
  ...rice,
  date: day,
  meal: 'lunch',
  quantity: 1,
  usualFoodId: null,
  source: 'manual',
  ...patch,
});

it('logs, edits and deletes a food, keeping the time it was first logged', async () => {
  const db = await testDatabase();
  const id = await saveEntry(db, user, entry(), at(12));
  const saved = (await getEntry(db, user, id))!;
  expect(saved).toMatchObject({ name: 'Rice', fatG: null, loggedAt: at(12).toISOString() });
  await saveEntry(db, user, { ...saved, quantity: 2 }, at(13), saved);
  expect(await listEntries(db, user, day)).toMatchObject([
    { id, quantity: 2, loggedAt: at(12).toISOString() },
  ]);
  expect(await listEntries(db, other, day)).toEqual([]);
  await deleteEntry(db, other, id, at(14));
  expect(await listEntries(db, user, day)).toHaveLength(1);
  await deleteEntry(db, user, id, at(14));
  expect(await listEntries(db, user, day)).toEqual([]);
  await expect(saveEntry(db, user, saved, at(15), saved)).rejects.toThrow('no longer available');
});

it('keeps a logged day as it was when the usual food changes or goes', async () => {
  const db = await testDatabase();
  const id = await saveUsualFood(db, user, rice, at(9));
  await saveEntry(db, user, entry({ usualFoodId: id, source: 'usual' }), at(12));
  await saveUsualFood(db, user, { ...rice, kcal: 999 }, at(13), id);
  await deleteUsualFood(db, user, id, at(14));
  expect(await listUsualFoods(db, user, day)).toEqual([]);
  expect((await listEntries(db, user, day))[0]).toMatchObject({ kcal: 200, name: 'Rice' });
});

it('puts the foods eaten most often first', async () => {
  const db = await testDatabase();
  await saveUsualFood(db, user, { ...rice, name: 'Apple' }, at(9));
  const often = await saveUsualFood(db, user, { ...rice, name: 'Zucchini' }, at(9));
  await saveEntry(db, user, entry({ usualFoodId: often }), at(12));
  const names = async (since: string) => (await listUsualFoods(db, user, since)).map((f) => f.name);
  expect(await names('2026-10-01')).toEqual(['Zucchini', 'Apple']);
  expect(await names('2026-10-09')).toEqual(['Apple', 'Zucchini']);
});

it('sums each day by amount eaten and orders meals through the day', async () => {
  const db = await testDatabase();
  await saveEntry(db, user, entry({ meal: 'dinner', quantity: 1.5 }), at(8));
  await saveEntry(db, user, entry({ meal: 'breakfast' }), at(9));
  await saveEntry(db, user, entry({ date: '2026-10-10' }), at(9));
  expect((await listEntries(db, user, day)).map((e) => e.meal)).toEqual(['breakfast', 'dinner']);
  expect(await listDayNutrition(db, user, '2026-10-01', '2026-10-09')).toEqual([
    { date: day, kcal: 500, proteinG: 10, carbsG: 112.5, fatG: 0 },
  ]);
  await copyMeal(db, user, await listEntries(db, user, day), '2026-10-09', at(20));
  expect(await listEntries(db, user, '2026-10-09')).toHaveLength(2);
});

it('adds water without losing quick taps or going below zero', async () => {
  const db = await testDatabase();
  await Promise.all([250, 250, 500].map((ml) => addWater(db, user, day, ml, at(9))));
  expect(await readWater(db, user, day)).toBe(1000);
  await addWater(db, user, day, -5000, at(10));
  expect(await readWater(db, user, day)).toBe(0);
  expect(await readWater(db, other, day)).toBe(0);
});
