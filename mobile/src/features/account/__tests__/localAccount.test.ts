import { expect, it, vi } from 'vitest';
import { testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import type { Database } from '../../../lib/db/database';
import { savePlan, saveDay } from '../../plans/plans';
import { saveWeight } from '../../weight/weightLog';
import { finishLeaving, removeLocalAccount } from '../localAccount';

const JAMES = '00000000-0000-4000-8000-000000000001';
const MARY = '00000000-0000-4000-8000-000000000002';
const now = new Date('2026-12-29T10:00:00Z');

function memoryStore(start: Record<string, string>) {
  const values = new Map(Object.entries(start));
  return {
    values,
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => void values.set(key, value),
    removeItem: async (key: string) => void values.delete(key),
    keys: async () => [...values.keys()],
  };
}
async function fill(db: Database, user: string) {
  await saveWeight(db, user, { date: '2026-12-29', weightKg: 80 }, now);

  const plan = {
    name: 'P',
    shape: 'cycle' as const,
    difficulty: 'standard' as const,
    active: true,
  };
  const planId = await savePlan(db, user, plan, now);
  await saveDay(db, user, { planId, position: 0, weekday: null, name: 'A', restDay: false }, now);
  await db.run(
    `INSERT INTO media (id, user_id, local_path, content_type, uploaded, created_at)
     VALUES (?, ?, ?, 'image/jpeg', 1, ?)`,
    [`photo-${user}`, user, `media/${user}.jpg`, now.toISOString()],
  );
  await db.run(
    `INSERT INTO workout_sessions (id, user_id, plan_id, day_id, local_date, started_at, status, notes, easier_today, snapshot, updated_at)
     VALUES (?, ?, ?, 'day', '2026-12-29', ?, 'completed', '', 0, '{}', ?)`,
    [`session-${user}`, user, planId, now.toISOString(), now.toISOString()],
  );
}
async function rowsOf(db: Database, user: string) {
  const tables = await db.all<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND sql LIKE '%user_id%'`,
  );
  let total = 0;
  for (const { name } of tables)
    total += (await db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${name} WHERE user_id = ?`, [
      user,
    ]))!.n;
  return total;
}

it('removes one account from the phone and leaves the other alone', async () => {
  const db = await testDatabase();
  await fill(db, JAMES);
  await fill(db, MARY);
  const marys = await rowsOf(db, MARY);
  const files = { remove: vi.fn() };
  const store = memoryStore({
    [`profit.coach.chat.${JAMES}`]: '[]',
    [`profit.reminders.${MARY}`]: '{}',
    'profit.theme': 'dark',
  });
  expect(await rowsOf(db, JAMES)).toBeGreaterThan(4);
  await removeLocalAccount({ db, store, files }, JAMES);
  expect(await rowsOf(db, JAMES)).toBe(0);
  expect(await rowsOf(db, MARY)).toBe(marys);
  expect(files.remove).toHaveBeenCalledExactlyOnceWith(`media/${JAMES}.jpg`);
  expect([...store.values.keys()]).toEqual([`profit.reminders.${MARY}`, 'profit.theme']);
});

it('finishes at the next start when the app closed halfway', async () => {
  const db = await testDatabase();
  await fill(db, JAMES);
  const store = memoryStore({});
  const broken = {
    remove: () => {
      throw new Error('closed');
    },
  };
  await expect(removeLocalAccount({ db, store, files: broken }, JAMES)).rejects.toThrow('closed');
  expect(await rowsOf(db, JAMES)).toBeGreaterThan(0);
  await finishLeaving({ db, store, files: null });
  expect(await rowsOf(db, JAMES)).toBe(0);
  expect(store.values.size).toBe(0);
  await finishLeaving({ db, store, files: null }); // Nothing to do is fine.
});
