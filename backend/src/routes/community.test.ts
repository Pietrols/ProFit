import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { GoogleVerifier } from '../auth/google.js';
import { loadConfig } from '../config.js';
import { unauthorized } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { mediaStore } from '../media/store.js';
import { openTestDatabase, resetTables } from '../test/db.js';

const database = openTestDatabase();
const directory = mkdtempSync(join(tmpdir(), 'profit-community-'));
const rejectGoogle: GoogleVerifier = async () => {
  throw unauthorized('GOOGLE_TOKEN_INVALID', 'not used');
};
const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 's'.repeat(40), AUTH_DEV_LOGIN: 'true' });
let clock = Date.parse('2026-10-09T10:00:00Z');
const app = createApp(config, createLogger(config), {
  db: database.db,
  verifyGoogle: rejectGoogle,
  now: () => new Date(clock),
  media: mediaStore(directory),
});
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

type Method = 'get' | 'put' | 'post' | 'delete';
async function person(name: string) {
  const signedIn = await request(app)
    .post('/auth/dev')
    .send({ email: `${name}@example.com` });
  const token = signedIn.body.session.accessToken as string;
  const call = (method: Method, path: string, body?: object) => {
    const sent = request(app)[method](path).set('Authorization', `Bearer ${token}`);
    return body ? sent.send(body) : sent;
  };
  const visibility = (isPublic: boolean, extra: object = {}) =>
    call('put', '/community/profile', {
      isPublic,
      showGoal: false,
      bio: '',
      photoId: null,
      rulesAccepted: isPublic,
      ...extra,
    });
  return { id: signedIn.body.user.id as string, token, call, visibility };
}

const exercise = {
  ref: 'Barbell_Squat',
  sets: 3,
  targetReps: 5,
  targetTimeSeconds: null,
  targetDistanceMetres: null,
  restSeconds: 90,
  logFields: ['reps', 'weight'],
  progression: { rule: 'weight', step: 2.5, repMin: null, repMax: null },
};
const custom = {
  name: 'Log carry',
  category: 'strongman',
  equipment: 'other',
  primaryMuscles: ['traps'],
  secondaryMuscles: [],
  tracking: 'distance_time',
  instructions: null,
  photoId: null as string | null,
};
const share = (n: number, patch: object = {}) => ({
  id: id(n),
  kind: 'plan',
  title: 'Strong basics',
  note: 'Good for the first month.',
  content: {
    version: 1,
    shape: 'cycle',
    difficulty: 'standard',
    days: [
      { name: 'Legs', weekday: null, restDay: false, exercises: [exercise] },
      { name: 'Off', weekday: null, restDay: true, exercises: [] },
    ],
    customExercises: [],
  },
  ...patch,
});
const withPhoto = (n: number, photoId: string) =>
  share(n, {
    content: {
      ...share(n).content,
      days: [
        {
          name: 'Odd',
          weekday: null,
          restDay: false,
          exercises: [{ ...exercise, ref: 'custom:0' }],
        },
      ],
      customExercises: [{ ...custom, photoId }],
    },
  });

beforeEach(async () => {
  await resetTables(database);
  clock = Date.parse('2026-10-09T10:00:00Z');
});
afterAll(async () => {
  await database.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('sharing', () => {
  it('lets a second account find and open a shared plan', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    await james.visibility(true);
    expect((await james.call('post', '/community/shares', share(1))).status).toBe(201);
    const feed = (await mary.call('get', '/community/feed')).body;
    expect(feed).toMatchObject({
      next: null,
      items: [{ id: id(1), title: 'Strong basics', days: 2, exercises: 1, mine: false, likes: 0 }],
    });
    const opened = await mary.call('get', `/community/shares/${id(1)}`);
    expect(opened.body.content).toEqual(share(1).content);
    expect(JSON.stringify(opened.body)).not.toContain('@example.com');
  });

  it('needs a public profile and posts a retried share once', async () => {
    const james = await person('james');
    const refused = await james.call('post', '/community/shares', share(1));
    expect([refused.status, refused.body.error.code]).toEqual([403, 'PROFILE_PRIVATE']);
    await james.visibility(true);
    await Promise.all([1, 2, 3].map(() => james.call('post', '/community/shares', share(1))));
    expect((await james.call('get', '/community/feed')).body.items).toHaveLength(1);
  });

  it('refuses anything outside the agreed bundle, such as a personal weight', async () => {
    const james = await person('james');
    await james.visibility(true);
    const post = async (content: object) =>
      (
        await james.call(
          'post',
          '/community/shares',
          share(1, { content: { ...share(1).content, ...content } }),
        )
      ).status;
    const day = share(1).content.days[0]!;
    expect(
      await post({ days: [{ ...day, exercises: [{ ...exercise, targetWeightKg: 100 }] }] }),
    ).toBe(400);
    expect(await post({ days: [{ ...day, exercises: [{ ...exercise, ref: 'custom:0' }] }] })).toBe(
      400,
    );
    expect(await post({ days: [share(1).content.days[1]] })).toBe(400);
    expect(
      (await james.call('post', '/community/shares', share(1, { kind: 'workout' }))).status,
    ).toBe(400);
  });

  it('lets only the author delete, and limits a day of sharing', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    await james.visibility(true);
    for (let n = 1; n <= 20; n += 1) await james.call('post', '/community/shares', share(n));
    expect((await james.call('post', '/community/shares', share(21))).status).toBe(429);
    clock += 25 * 60 * 60_000;
    // The clock moved past the access token's life, so sign in again.
    const again = await person('james');
    expect((await again.call('post', '/community/shares', share(21))).status).toBe(201);
    const later = await person('mary');
    expect(mary.id).toBe(later.id);
    expect((await later.call('delete', `/community/shares/${id(21)}`)).status).toBe(404);
    expect((await again.call('delete', `/community/shares/${id(21)}`)).status).toBe(204);
    expect((await again.call('get', `/community/shares/${id(21)}`)).status).toBe(404);
  });
});

describe('privacy', () => {
  it('starts private and hides everything at once when someone goes private', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    expect((await james.call('get', '/community/profile')).body.isPublic).toBe(false);
    expect((await mary.call('get', `/community/people/${james.id}`)).status).toBe(404);
    expect((await mary.call('put', `/community/people/${james.id}/follow`)).status).toBe(404);

    await james.visibility(true);
    await james.call('post', '/community/shares', share(1));
    await mary.call('put', `/community/people/${james.id}/follow`);
    expect((await mary.call('get', `/community/people/${james.id}`)).status).toBe(200);

    await james.visibility(false);
    expect((await mary.call('get', '/community/feed')).body.items).toEqual([]);
    expect((await mary.call('get', '/community/feed?scope=following')).body.items).toEqual([]);
    expect((await mary.call('get', `/community/shares/${id(1)}`)).status).toBe(404);
    expect((await mary.call('put', `/community/shares/${id(1)}/like`)).status).toBe(404);
    expect((await mary.call('get', `/community/people/${james.id}`)).status).toBe(404);
    expect((await james.call('get', `/community/shares/${id(1)}`)).status).toBe(200);
    expect((await mary.call('delete', `/community/people/${james.id}/follow`)).status).toBe(200);
  });

  it('shows the goal only when the person chose to', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    await james.call('get', '/me');
    await request(app)
      .patch('/me')
      .set('Authorization', `Bearer ${james.token}`)
      .send({ goal: 'powerlifting' });
    await james.visibility(true, { bio: 'Lifts early.' });
    const view = async () =>
      (await mary.call('get', `/community/people/${james.id}`)).body.person as object;
    expect(await view()).toMatchObject({ bio: 'Lifts early.', goal: null });
    await james.visibility(true, { showGoal: true });
    expect(await view()).toMatchObject({ goal: 'powerlifting' });
    expect(await view()).not.toHaveProperty('email');
  });

  it('opens a photo only through a visible share or public profile', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    const upload = (who: typeof james, n: number) =>
      request(app)
        .put(`/media/${id(n)}`)
        .set('Authorization', `Bearer ${who.token}`)
        .set('Content-Type', 'image/jpeg')
        .send(JPEG);
    await upload(james, 50);
    await upload(james, 51);
    await upload(mary, 60);
    const sees = async (n: number) => (await mary.call('get', `/media/${id(n)}`)).status;
    await james.visibility(true);
    expect(await sees(50)).toBe(404);
    const stolen = await james.call('post', '/community/shares', withPhoto(1, id(60)));
    expect(stolen.status).toBe(400);
    expect((await james.call('post', '/community/shares', withPhoto(1, id(50)))).status).toBe(201);
    expect([await sees(50), await sees(51)]).toEqual([200, 404]);
    await james.visibility(true, { photoId: id(51) });
    expect(await sees(51)).toBe(200);
    await james.visibility(false, { photoId: id(51) });
    expect([await sees(50), await sees(51)]).toEqual([404, 404]);
    await james.visibility(true);
    await james.call('delete', `/community/shares/${id(1)}`);
    expect(await sees(50)).toBe(404);
  });
});

describe('finding things', () => {
  it('pages through the feed without repeats, and filters it', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    await james.visibility(true);
    await mary.visibility(true);
    for (let n = 1; n <= 19; n += 1) await james.call('post', '/community/shares', share(n));
    for (let n = 101; n <= 104; n += 1)
      await mary.call('post', '/community/shares', share(n, { title: `100% legs ${n}` }));
    const seen: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const path: string = `/community/feed${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`;
      const page = (await mary.call('get', path)).body as {
        items: { id: string }[];
        next: string | null;
      };
      seen.push(...page.items.map((item) => item.id));
      cursor = page.next;
    }
    expect(seen).toHaveLength(23);
    expect(new Set(seen).size).toBe(23);
    const found = async (query: string) =>
      (await james.call('get', `/community/feed?${query}`)).body.items.length;
    expect(await found('q=100%25')).toBe(4);
    expect(await found('q=STRONG')).toBe(19);
    expect(await found('kind=workout')).toBe(0);
    expect(await found('scope=following')).toBe(0);
    await james.call('put', `/community/people/${mary.id}/follow`);
    expect(await found('scope=following')).toBe(4);
  });

  it('counts each like and follow once', async () => {
    const [james, mary] = [await person('james'), await person('mary')];
    await james.visibility(true);
    await james.call('post', '/community/shares', share(1));
    const like = (method: Method) => mary.call(method, `/community/shares/${id(1)}/like`);
    await like('put');
    expect((await like('put')).body).toEqual({ likes: 1, liked: true });
    expect((await like('delete')).body).toEqual({ likes: 0, liked: false });
    await mary.call('put', `/community/people/${james.id}/follow`);
    await mary.call('put', `/community/people/${james.id}/follow`);
    const profile = (await mary.call('get', `/community/people/${james.id}`)).body;
    expect(profile.person).toMatchObject({ followers: 1, following: true, mine: false });
    expect(profile.shares).toHaveLength(1);
    expect((await james.call('put', `/community/people/${james.id}/follow`)).status).toBe(400);
  });
});
