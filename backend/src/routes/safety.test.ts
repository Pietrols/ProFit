import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { openReports, resolveReport } from '../community/safety.js';
import { mediaStore } from '../media/store.js';
import { openTestDatabase, resetTables } from '../test/db.js';
import { signInAs, testApp, testId as id, type Person } from '../test/people.js';

const database = openTestDatabase();
const directory = mkdtempSync(join(tmpdir(), 'profit-safety-'));
const now = new Date('2026-12-29T10:00:00Z');
const app = testApp({ db: database.db, now: () => now, media: mediaStore(directory) });

const profile = (extra: object = {}) => ({
  isPublic: true,
  showGoal: false,
  bio: 'Lifts early.',
  photoId: null,
  rulesAccepted: true,
  ...extra,
});
const exercise = {
  ref: 'Barbell_Squat',
  sets: 3,
  targetReps: 5,
  targetTimeSeconds: null,
  targetDistanceMetres: null,
  restSeconds: 90,
  logFields: ['reps', 'weight'],
  progression: null,
};
const share = (n: number) => ({
  id: id(n),
  kind: 'plan',
  title: `Plan ${n}`,
  note: 'My week.',
  content: {
    version: 1,
    shape: 'cycle',
    difficulty: 'standard',
    days: [{ name: 'A', weekday: null, restDay: false, exercises: [exercise] }],
    customExercises: [],
  },
});
async function publicPerson(name: string, shareNumber: number) {
  const who = await signInAs(app, name);
  await who.call('put', '/community/profile').send(profile()).expect(200);
  await who.call('post', '/community/shares').send(share(shareNumber)).expect(201);
  return who;
}
const titles = async (who: Person) =>
  (await who.call('get', '/community/feed').expect(200)).body.items.map(
    (item: { title: string }) => item.title,
  );
const flag = (n: number, extra: object) => ({ id: id(n), reason: 'offensive', note: '', ...extra });

beforeEach(() => resetTables(database));
afterAll(async () => {
  await database.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('community rules', () => {
  it('must be accepted before a profile is public, once', async () => {
    const james = await signInAs(app, 'james');
    const send = (body: object) => james.call('put', '/community/profile').send(body);
    await send(profile({ rulesAccepted: false })).expect(400);
    expect((await send(profile()).expect(200)).body.rulesAccepted).toBe(true);
    const hidden = await send(profile({ isPublic: false, rulesAccepted: false })).expect(200);
    expect(hidden.body).toMatchObject({ isPublic: false, rulesAccepted: true });
  });
});

describe('blocking', () => {
  it('hides two people from each other everywhere and ends follows', async () => {
    const james = await publicPerson('james', 1);
    const mary = await publicPerson('mary', 2);
    await mary.call('put', `/community/people/${james.id}/follow`).expect(200);
    await james.call('put', `/community/people/${mary.id}/block`).expect(204);
    await james.call('put', `/community/people/${mary.id}/block`).expect(204);

    expect(await titles(james)).toEqual(['Plan 1']);
    expect(await titles(mary)).toEqual(['Plan 2']);
    await mary.call('get', `/community/people/${james.id}`).expect(404);
    await mary.call('get', `/community/shares/${id(1)}`).expect(404);
    await james.call('get', `/community/people/${mary.id}`).expect(404);
    await mary.call('put', `/community/people/${james.id}/follow`).expect(404);

    const list = (who: Person) => who.call('get', '/community/blocks').expect(200);
    expect((await list(james)).body.people).toEqual([{ id: mary.id, name: 'mary' }]);
    expect((await list(mary)).body.people).toEqual([]); // Never says who blocked you.

    await james.call('delete', `/community/people/${mary.id}/block`).expect(204);
    const again = await mary.call('get', `/community/people/${james.id}`).expect(200);
    expect(again.body.person.following).toBe(false);
  });

  it('covers photos, and refuses blocking yourself or nobody', async () => {
    const james = await publicPerson('james', 1);
    const mary = await signInAs(app, 'mary');
    await james
      .call('put', `/media/${id(50)}`)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]))
      .expect(201);
    await james
      .call('put', '/community/profile')
      .send(profile({ photoId: id(50) }))
      .expect(200);
    await mary.call('get', `/media/${id(50)}`).expect(200);
    await james.call('put', `/community/people/${mary.id}/block`).expect(204);
    await mary.call('get', `/media/${id(50)}`).expect(404);
    await james.call('put', `/community/people/${james.id}/block`).expect(400);
    await james.call('put', `/community/people/${id(99)}/block`).expect(404);
  });
});

describe('reports', () => {
  it('keeps what was said, counts a retry once and checks the subject', async () => {
    const james = await publicPerson('james', 1);
    const mary = await signInAs(app, 'mary');
    const send = (who: Person, body: object) => who.call('post', '/community/reports').send(body);
    const about = flag(10, { kind: 'share', targetId: id(1), note: 'Look at the title.' });
    await send(mary, about).expect(204);
    await send(mary, about).expect(204);
    await send(mary, flag(11, { kind: 'person', targetId: james.id })).expect(204);
    await send(mary, flag(12, { kind: 'coach', text: 'Train through the pain.' })).expect(204);
    await send(mary, flag(13, { kind: 'coach' })).expect(400);
    await send(mary, flag(14, { kind: 'share', targetId: id(99) })).expect(404);
    await send(james, flag(15, { kind: 'share', targetId: id(1) })).expect(400);

    expect((await openReports(database.db)).map(({ kind, excerpt }) => [kind, excerpt])).toEqual(
      expect.arrayContaining([
        ['share', 'Plan 1\nMy week.'],
        ['person', 'james\nLifts early.'],
        ['coach', 'Train through the pain.'],
      ]),
    );
  });

  it('lets a moderator remove a share, then the person', async () => {
    const james = await publicPerson('james', 1);
    const mary = await signInAs(app, 'mary');
    const send = (body: object) => mary.call('post', '/community/reports').send(body).expect(204);
    await send(flag(10, { kind: 'share', targetId: id(1) }));
    await resolveReport(database.db, id(10), 'remove-share', now);
    expect(await titles(mary)).toEqual([]);
    await expect(resolveReport(database.db, id(10), 'remove-share', now)).rejects.toThrow(
      'not about a share',
    );

    await send(flag(11, { kind: 'person', targetId: james.id }));
    await resolveReport(database.db, id(11), 'remove-person', now);
    expect(await openReports(database.db)).toEqual([]);
    await mary.call('get', `/community/people/${james.id}`).expect(404);
    const back = await james.call('put', '/community/profile').send(profile()).expect(403);
    expect(back.body.error.code).toBe('PROFILE_REMOVED');
  });
});
