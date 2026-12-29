import { expect, it } from 'vitest';
import { jsonSetting } from '../storage/jsonSetting';

const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => void values.set(key, value),
  };
};
const isNumber = (value: unknown): value is number => typeof value === 'number';

it('reads back a saved value and falls back when it is missing or damaged', async () => {
  const store = memory();
  const setting = jsonSetting(store, 'rounds', 3, isNumber);
  expect(await setting.read()).toBe(3);
  await setting.write(5);
  expect(await setting.read()).toBe(5);
  store.values.set('rounds', '"five"');
  expect(await setting.read()).toBe(3);
  store.values.set('rounds', '{');
  expect(await setting.read()).toBe(3);
  await expect(setting.write('5' as never)).rejects.toThrow('cannot be saved');
});
