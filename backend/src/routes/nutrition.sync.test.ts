import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { GoogleVerifier } from '../auth/google.js';
import { loadConfig } from '../config.js';
import { unauthorized } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { mealEntryRecord } from '../sync/nutrition.js';
import { openTestDatabase, resetTables } from '../test/db.js';
const database = openTestDatabase();
const rejectGoogle: GoogleVerifier = async () => {
  throw unauthorized('GOOGLE_TOKEN_INVALID', 'not used');
};
const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 's'.repeat(40), AUTH_DEV_LOGIN: 'true' });
const app = createApp(config, createLogger(config), {
  db: database.db,
  verifyGoogle: rejectGoogle,
  now: () => new Date('2026-10-08T10:00:00Z'),
});
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sync = (n: number) => ({ id: id(n), updatedAt: '2026-10-08T09:00:00.000Z', deletedAt: null });
const nutrients = {
  kcal: 210,
  proteinG: 4.5,
  carbsG: 46,
  fatG: 0.8,
  fibreG: null,
  sodiumMg: null,
};
const entry = {
  ...sync(2),
  date: '2026-10-08',
  meal: 'lunch',
  name: 'Rice',
  serving: '1 cup',
  quantity: 1.5,
  ...nutrients,
  usualFoodId: id(1),
  source: 'usual',
  loggedAt: '2026-10-08T09:00:00.000Z',
};
const records = () => ({
  usual_foods: [{ ...sync(1), name: 'Rice', serving: '1 cup', ...nutrients }],
  meal_entries: [entry],
  water_days: [{ ...sync(3), date: '2026-10-08', millilitres: 1750 }],
});
async function signIn(email = 'peter@example.com') {
  return (await request(app).post('/auth/dev').send({ email })).body.session.accessToken as string;
}
const push = (token: string, changes: unknown) =>
  request(app)
    .post('/sync/push')
    .set('Authorization', `Bearer ${token}`)
    .send({ protocol: 2, changes });
const pull = (token: string) =>
  request(app).get('/sync/pull').query({ protocol: 2 }).set('Authorization', `Bearer ${token}`);
beforeEach(() => resetTables(database));
afterAll(() => database.close());

describe('nutrition sync', () => {
  it('round trips foods, meals and water, keeping unknown nutrients unknown', async () => {
    const token = await signIn();
    const result = await push(token, records());
    expect(result.body.rejected).toEqual([]);
    expect((await pull(token)).body.changes).toMatchObject(records());
  });

  it("keeps one person out of another person's food log", async () => {
    await push(await signIn(), records());
    const other = await signIn('other@example.com');
    expect((await pull(other)).body.changes.meal_entries).toEqual([]);
    const newer = {
      meal_entries: [{ ...entry, name: 'Taken', updatedAt: '2026-10-08T09:30:00Z' }],
    };
    expect((await push(other, newer)).body.ignored).toEqual([id(2)]);
  });

  it('refuses impossible amounts', () => {
    const ok = (patch: object) => mealEntryRecord.safeParse({ ...entry, ...patch }).success;
    expect(ok({})).toBe(true);
    expect(ok({ kcal: -1 })).toBe(false);
    expect(ok({ quantity: 0 })).toBe(false);
    expect(ok({ meal: 'brunch' })).toBe(false);
    expect(ok({ proteinG: 5000 })).toBe(false);
  });

  it('stores depth and a manual target on the profile, with a floor', async () => {
    const token = await signIn();
    const patch = (body: object) =>
      request(app).patch('/me').set('Authorization', `Bearer ${token}`).send(body);
    const saved = await patch({ nutritionDepth: 'detailed', calorieTarget: 2400 });
    expect(saved.body.profile).toMatchObject({ nutritionDepth: 'detailed', calorieTarget: 2400 });
    expect((await patch({ calorieTarget: 800 })).status).toBe(400);
    expect((await patch({ calorieTarget: null })).body.profile.calorieTarget).toBeNull();
  });
});
