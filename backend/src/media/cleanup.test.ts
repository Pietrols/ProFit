import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { communityProfiles, media, users } from '../db/schema.js';
import { openTestDatabase, resetTables } from '../test/db.js';
import { testId as id } from '../test/people.js';
import { cleanMedia } from './cleanup.js';

const database = openTestDatabase();
const root = mkdtempSync(join(tmpdir(), 'profit-cleanup-'));
const now = new Date('2026-12-29T10:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000);
const [james, gone] = [id(1), id(2)];

function file(owner: string, name: string, ageDays: number) {
  mkdirSync(join(root, owner), { recursive: true });
  writeFileSync(join(root, owner, name), 'x');
  utimesSync(join(root, owner, name), daysAgo(ageDays), daysAgo(ageDays));
}

beforeEach(() => resetTables(database));
afterAll(async () => {
  await database.close();
  rmSync(root, { recursive: true, force: true });
});

it('keeps used and recent photos, and removes the rest once', async () => {
  await database.db
    .insert(users)
    .values({ id: james, googleSub: 'j', email: 'j@example.com', displayName: 'James' });
  const photo = (n: number, days: number) => ({
    id: id(n),
    userId: james,
    contentType: 'image/jpeg',
    bytes: 1,
    fileRevision: 'new',
    createdAt: daysAgo(days),
  });
  await database.db.insert(media).values([photo(10, 90), photo(11, 90), photo(12, 5)]);
  await database.db
    .insert(communityProfiles)
    .values({ userId: james, isPublic: true, photoId: id(10) });
  for (const n of [10, 11, 12]) file(james, `${id(n)}.new`, 60);
  file(james, `${id(10)}.old`, 60); // Replaced by a newer version.
  file(james, `${id(13)}.new`, 0); // Uploading right now.
  file(gone, `${id(14)}.new`, 60); // Left behind by a deleted account.

  expect(await cleanMedia(database.db, root, now)).toEqual({ rows: 1, files: 3 });
  expect(readdirSync(join(root, james)).sort()).toEqual([
    `${id(10)}.new`,
    `${id(12)}.new`,
    `${id(13)}.new`,
  ]);
  expect(existsSync(join(root, gone))).toBe(false);
  expect(await cleanMedia(database.db, root, now)).toEqual({ rows: 0, files: 0 });
});
