import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { unauthorized } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { mediaStore } from '../media/store.js';
import { openTestDatabase, resetTables } from '../test/db.js';

// Taking your data out, and leaving.

const database = openTestDatabase();
const directory = mkdtempSync(join(tmpdir(), 'profit-leaving-'));
const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 's'.repeat(40), AUTH_DEV_LOGIN: 'true' });
const app = createApp(config, createLogger(config), {
  db: database.db,
  verifyGoogle: async () => {
    throw unauthorized('GOOGLE_TOKEN_INVALID', 'not used');
  },
  now: () => new Date('2026-12-29T10:00:00Z'),
  media: mediaStore(directory),
});
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PHOTO = id(50);

async function person(name: string) {
  const { body } = await request(app)
    .post('/auth/dev')
    .send({ email: `${name}@example.com` });
  const call = (method: 'get' | 'put' | 'post' | 'delete', path: string) =>
    request(app)[method](path).set('Authorization', `Bearer ${body.session.accessToken}`);
  return { id: body.user.id as string, refreshToken: body.session.refreshToken as string, call };
}
type Person = Awaited<ReturnType<typeof person>>;

const weighIn = (n: number, deletedAt: string | null = null) => ({
  id: id(n),
  date: '2026-12-28',
  weightKg: 80 + n,
  note: null,
  updatedAt: '2026-12-28T08:00:00.000Z',
  deletedAt,
});
const push = (who: Person, records: object[]) =>
  who.call('post', '/sync/push').send({ protocol: 2, changes: { weight_entries: records } });

async function withRecords(name: string, first: number) {
  const who = await person(name);
  const pushed = await push(who, [
    weighIn(first),
    weighIn(first + 1, '2026-12-28T09:00:00.000Z'),
  ]).expect(200);
  expect(pushed.body.rejected).toEqual([]);
  return who;
}

beforeEach(() => resetTables(database));
afterAll(async () => {
  await database.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('GET /me/export', () => {
  it('gives a person all of their own records and nothing of anyone else', async () => {
    const james = await withRecords('james', 1);
    await withRecords('mary', 10);
    const { body } = await james.call('get', '/me/export').expect(200);
    expect(body).toMatchObject({ app: 'ProFit', version: 1, user: { email: 'james@example.com' } });
    expect(body.records.weight_entries).toMatchObject([{ id: id(1), weightKg: 81 }]);
    expect(Object.keys(body.records)).toContain('workout_sessions');
    expect(JSON.stringify(body)).not.toContain('mary');
    expect(JSON.stringify(body)).not.toContain(james.refreshToken);
  });
});

describe('DELETE /me', () => {
  it('needs the word typed out', async () => {
    const james = await person('james');
    await james.call('delete', '/me').send({}).expect(400);
    await james.call('delete', '/me').send({ confirm: 'yes' }).expect(400);
    await james.call('get', '/me').expect(200);
  });

  it('removes rows, photos and every sign-in, and leaves others alone', async () => {
    const james = await withRecords('james', 1);
    const mary = await withRecords('mary', 10);
    await james
      .call('put', `/media/${PHOTO}`)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]))
      .expect(201);
    expect(existsSync(join(directory, james.id))).toBe(true);

    await james.call('delete', '/me').send({ confirm: 'DELETE' }).expect(204);
    expect(existsSync(join(directory, james.id))).toBe(false);
    const { rows } = await database.db.execute(
      sql`SELECT count(*)::int AS left FROM weight_entries WHERE user_id = ${james.id}`,
    );
    expect(rows).toEqual([{ left: 0 }]);

    // The other phone still holds a token that has not expired.
    await james.call('get', '/me').expect(401);
    await push(james, [weighIn(3)]).expect(401);
    await request(app).post('/auth/refresh').send({ refreshToken: james.refreshToken }).expect(401);
    const kept = await mary.call('get', '/me/export').expect(200);
    expect(kept.body.records.weight_entries).toHaveLength(1);
  });

  it('starts empty when the same person signs in again later', async () => {
    const before = await withRecords('james', 1);
    await before.call('delete', '/me').send({ confirm: 'DELETE' }).expect(204);
    const after = await person('james');
    expect(after.id).not.toBe(before.id);
    const { body } = await after.call('get', '/me/export').expect(200);
    expect(body.records.weight_entries).toEqual([]);
  });
});
