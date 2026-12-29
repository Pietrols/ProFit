import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { GoogleVerifier } from '../auth/google.js';
import { loadConfig } from '../config.js';
import { unauthorized } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { openTestDatabase, resetTables } from '../test/db.js';
import { setLogRecord, workoutSessionRecord } from '../sync/collections.js';

const database = openTestDatabase();
const rejectGoogle: GoogleVerifier = async () => {
  throw unauthorized('GOOGLE_TOKEN_INVALID', 'not used');
};
const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 's'.repeat(40), AUTH_DEV_LOGIN: 'true' });
const app = createApp(config, createLogger(config), {
  db: database.db,
  verifyGoogle: rejectGoogle,
  now: () => new Date('2026-10-09T10:00:00Z'),
});
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = (n: number) => new Date(Date.UTC(2026, 9, 9, 9, n)).toISOString();
const sync = (n: number) => ({ id: id(n), updatedAt: at(5), deletedAt: null });
const snapshot = {
  planName: 'My cycle',
  dayName: 'Push',
  difficulty: 'standard',
  restDay: false,
  exercises: [
    {
      exerciseId: 'Barbell_Bench_Press',
      name: 'Bench press',
      sets: 3,
      targetReps: 8,
      targetTimeSeconds: null,
      targetDistanceMetres: null,
      restSeconds: 60,
      logFields: ['reps', 'weight', 'RPE', 'notes'],
    },
  ],
};
const session = () => ({
  ...sync(1),
  planId: id(10),
  dayId: id(11),
  localDate: '2026-10-09',
  startedAt: at(0),
  endedAt: null,
  status: 'active',
  notes: '',
  easierToday: false,
  snapshot,
});
const set = () => ({
  ...sync(2),
  sessionId: id(1),
  exercisePosition: 0,
  setIndex: 0,
  loggedAt: at(1),
  logFields: ['reps', 'weight', 'RPE', 'notes'],
  values: { reps: 8, weight: 45, RPE: 7.5, notes: 'Smooth' },
});
function structuralRecords() {
  const item = {
    ...sync(4),
    sessionId: id(1),
    origin: 'added',
    originalPosition: null,
    replacesItemId: null,
    position: 1,
    state: 'active',
    reason: null,
    exercise: snapshot.exercises[0],
  };
  const stable = {
    ...set(),
    id: 'a3b5b5e6-aca0-5707-b8c2-3186eba06b4b',
    exercisePosition: null,
    itemId: item.id,
    side: 'bilateral',
    targetsAtPerformance: {
      sets: 3,
      targetReps: 8,
      targetTimeSeconds: null,
      targetDistanceMetres: null,
      restSeconds: 0,
    },
    values: { weight: 0, reps: 8 },
  };
  return { item, stable };
}
async function signIn(email = 'workout@example.com') {
  return (await request(app).post('/auth/dev').send({ email })).body.session.accessToken as string;
}
const push = (token: string, changes: unknown) =>
  request(app)
    .post('/sync/push')
    .set('Authorization', `Bearer ${token}`)
    .send({ protocol: 2, changes });
const pull = (token: string, since = 0, limit = 500) =>
  request(app)
    .get('/sync/pull')
    .query({ protocol: 2, since, limit })
    .set('Authorization', `Bearer ${token}`);
beforeEach(() => resetTables(database));
afterAll(() => database.close());

describe('workout sync', () => {
  it('advertises transport compatibility and accepts protocol 2 with legacy result shapes', async () => {
    const token = await signIn();
    const auth = `Bearer ${token}`;
    expect((await request(app).get('/sync/capabilities').set('Authorization', auth)).body).toEqual({
      protocols: [1, 2],
      minimumProtocol: 2,
      features: ['workout_structure_v1'],
    });
    const changes = { workout_sessions: [session()], set_logs: [set()] };
    const response = await request(app)
      .post('/sync/push')
      .set('Authorization', auth)
      .send({ protocol: 2, changes });
    expect(response.body.applied).toEqual([id(1), id(2)]);
    const page = await request(app)
      .get('/sync/pull')
      .query({ protocol: 2 })
      .set('Authorization', auth);
    expect(page.body.changes).toMatchObject(changes);
  });

  it('rejects unsupported versions before applying any changes or returning a pull page', async () => {
    const token = await signIn();
    const auth = `Bearer ${token}`;
    const denied = await request(app)
      .post('/sync/push')
      .set('Authorization', auth)
      .send({ protocol: 3, changes: { workout_sessions: [session()] } });
    expect(denied.status).toBe(426);
    expect(denied.body.error.code).toBe('SYNC_UPGRADE_REQUIRED');
    expect((await pull(token)).body.changes.workout_sessions).toEqual([]);
    expect(
      (await request(app).get('/sync/pull').query({ protocol: 3 }).set('Authorization', auth))
        .status,
    ).toBe(426);
    expect((await request(app).get('/sync/capabilities')).status).toBe(401);
  });
  it.each([undefined, 1])(
    'rejects old protocol %s as a whole request without changing rows',
    async (protocol) => {
      const token = await signIn();
      const changes = { workout_sessions: [session()], set_logs: [set()] };
      await push(token, changes);
      const before = (await pull(token)).body;
      const denied = await request(app)
        .post('/sync/push')
        .set('Authorization', `Bearer ${token}`)
        .send({
          protocol,
          changes: {
            workout_sessions: [{ ...session(), notes: 'Must not apply', updatedAt: at(20) }],
            set_logs: [{ ...set(), deletedAt: at(20), updatedAt: at(20) }],
          },
        });
      expect(denied.status).toBe(426);
      expect(denied.body.error.code).toBe('SYNC_UPGRADE_REQUIRED');
      const deniedPull = await request(app)
        .get('/sync/pull')
        .set('Authorization', `Bearer ${token}`)
        .query({ protocol, since: before.cursor });
      expect(deniedPull.status).toBe(426);
      expect(deniedPull.body).not.toHaveProperty('changes');
      expect((await pull(token)).body).toEqual(before);
    },
  );

  it('round trips nullable stable results and items alongside pending legacy changes and tombstones', async () => {
    const token = await signIn();
    const { item, stable } = structuralRecords();
    const deleted = { ...set(), id: id(5), setIndex: 1, updatedAt: at(10), deletedAt: at(10) };
    const changes = {
      workout_sessions: [session()],
      set_logs: [set(), stable, deleted],
      session_items: [item],
    };
    const result = await push(token, changes);
    expect(result.status).toBe(200);
    expect(result.body.rejected).toEqual([]);
    expect(result.body.applied).toHaveLength(5);
    const received = (await pull(token)).body.changes;
    expect(received.session_items).toEqual([item]);
    expect(received.set_logs).toContainEqual(stable);
    expect(received.set_logs).toContainEqual({
      ...deleted,
      itemId: null,
      side: null,
      targetsAtPerformance: null,
    });
    expect((await push(token, changes)).body.ignored).toHaveLength(5);
  });

  it('paginates child-before-item-before-session arrival through one cursor without dropping metadata', async () => {
    const token = await signIn();
    const { item, stable } = structuralRecords();
    expect((await push(token, { set_logs: [stable] })).body.applied).toEqual([stable.id]);
    expect((await push(token, { session_items: [item] })).body.applied).toEqual([item.id]);
    await push(token, { workout_sessions: [session()] });
    const first = (await pull(token, 0, 1)).body;
    expect(first.changes.set_logs).toEqual([stable]);
    expect(first.changes.session_items).toEqual([]);
    const second = (await pull(token, first.cursor, 1)).body;
    expect(second.changes.session_items).toEqual([item]);
    const third = (await pull(token, second.cursor, 1)).body;
    expect(third.changes.workout_sessions).toEqual([session()]);
    expect([first.hasMore, second.hasMore, third.hasMore]).toEqual([true, true, false]);
    expect(third.cursor).toBeGreaterThan(second.cursor);
    expect(second.cursor).toBeGreaterThan(first.cursor);
  });

  it('isolates structural ownership, rejects partial result metadata and keeps tombstones authoritative', async () => {
    const owner = await signIn();
    const foreign = await signIn('foreign@example.com');
    const { item, stable } = structuralRecords();
    const changes = { session_items: [item], set_logs: [stable] };
    await push(owner, changes);
    expect(
      (
        await push(foreign, {
          session_items: [{ ...item, position: 0, updatedAt: at(20) }],
          set_logs: [{ ...stable, values: { weight: 100, reps: 8 }, updatedAt: at(20) }],
        })
      ).body.ignored,
    ).toHaveLength(2);
    const foreignPage = (await pull(foreign)).body.changes;
    expect(foreignPage.session_items).toEqual([]);
    expect(foreignPage.set_logs).toEqual([]);
    const invalid = await push(owner, { set_logs: [{ ...stable, id: id(6), side: null }] });
    expect(invalid.body.applied).toEqual([]);
    expect(invalid.body.rejected).toMatchObject([{ collection: 'set_logs', id: id(6) }]);
    const removed = { ...item, state: 'removed', updatedAt: at(20), deletedAt: at(20) };
    const deleted = { ...stable, updatedAt: at(20), deletedAt: at(20) };
    await push(owner, { session_items: [removed], set_logs: [deleted] });
    expect((await push(owner, changes)).body.ignored).toHaveLength(2);
    const received = (await pull(owner)).body.changes;
    expect(received.session_items).toEqual([removed]);
    expect(received.set_logs).toEqual([deleted]);
  });

  it('round trips snapshots, selected values, completed state and retries', async () => {
    const token = await signIn();
    const changes = { workout_sessions: [session()], set_logs: [set()] };
    expect((await push(token, changes)).body).toEqual({
      applied: [id(1), id(2)],
      ignored: [],
      rejected: [],
    });
    expect((await pull(token)).body.changes).toMatchObject(changes);
    expect((await push(token, changes)).body.ignored).toHaveLength(2);
    const completed = {
      ...session(),
      status: 'completed',
      endedAt: at(20),
      notes: 'Good session',
      easierToday: true,
      updatedAt: at(20),
    };
    expect((await push(token, { workout_sessions: [completed] })).body.applied).toEqual([id(1)]);
    expect((await pull(token)).body.changes.workout_sessions).toEqual([completed]);
  });
  it('isolates users and prevents ownership theft even with newer timestamps', async () => {
    const a = await signIn();
    const b = await signIn('other@example.com');
    await push(a, { workout_sessions: [session()], set_logs: [set()] });
    const theft = {
      workout_sessions: [{ ...session(), updatedAt: at(30) }],
      set_logs: [{ ...set(), updatedAt: at(30) }],
    };
    expect((await push(b, theft)).body.ignored).toHaveLength(2);
    const empty = (await pull(b)).body.changes;
    expect(empty.workout_sessions).toEqual([]);
    expect(empty.set_logs).toEqual([]);
    // A foreign soft link only returns the caller's own row, never its foreign parent.
    expect((await push(b, { set_logs: [{ ...set(), id: id(3) }] })).body.applied).toEqual([id(3)]);
    expect((await pull(b)).body.changes.workout_sessions).toEqual([]);
    expect((await pull(a)).body.changes.set_logs).toHaveLength(1);
  });
  it('rejects bad selected values without blocking valid rows', async () => {
    const token = await signIn();
    const result = await push(token, {
      workout_sessions: [session()],
      set_logs: [
        set(),
        { ...set(), id: id(3), logFields: ['reps'], values: { reps: 8, weight: 20 } },
        { ...set(), id: id(4), values: { reps: -1 } },
        { ...set(), id: id(5), values: { extra: 1 } },
        { ...set(), id: id(6), values: {} },
        { ...set(), id: id(7), logFields: ['reps', 'reps'] },
      ],
    });
    expect(result.body.applied).toEqual([id(1), id(2)]);
    expect(result.body.rejected).toHaveLength(5);
  });
  it('accepts children first and uses one paginated cursor for both collections', async () => {
    const token = await signIn();
    expect((await push(token, { set_logs: [set()] })).body.applied).toEqual([id(2)]);
    await push(token, { workout_sessions: [session()] });
    const first = (await pull(token, 0, 1)).body;
    expect(first.changes.set_logs).toEqual([
      { ...set(), itemId: null, side: null, targetsAtPerformance: null },
    ]);
    expect(first.hasMore).toBe(true);
    const second = (await pull(token, first.cursor, 1)).body;
    expect(second.changes.workout_sessions).toEqual([session()]);
    expect(second.hasMore).toBe(false);
    expect(second.cursor).toBeGreaterThan(first.cursor);
  });
  it('syncs tombstones and ignores stale attempts to revive them', async () => {
    const token = await signIn();
    await push(token, { workout_sessions: [session()], set_logs: [set()] });
    const deadSession = { ...session(), deletedAt: at(20), updatedAt: at(20) };
    const deadSet = { ...set(), deletedAt: at(20), updatedAt: at(20) };
    await push(token, { workout_sessions: [deadSession], set_logs: [deadSet] });
    expect(
      (await push(token, { workout_sessions: [session()], set_logs: [set()] })).body.ignored,
    ).toHaveLength(2);
    expect((await pull(token)).body.changes).toMatchObject({
      workout_sessions: [deadSession],
      set_logs: [deadSet],
    });
  });
});

describe('workout wire validation', () => {
  it.each([
    { localDate: '2026-02-30' },
    { startedAt: 'yesterday' },
    { status: 'finished' },
    { endedAt: at(2) },
    { status: 'completed', endedAt: null },
    { status: 'completed', endedAt: '2026-10-08T09:00:00.000Z' },
    { snapshot: { ...snapshot, exercises: [] } },
    { snapshot: { ...snapshot, restDay: true } },
    { snapshot: { ...snapshot, exercises: Array(101).fill(snapshot.exercises[0]) } },
    { notes: 'x'.repeat(2001) },
  ])('rejects invalid session %j', (patch) => {
    expect(workoutSessionRecord.safeParse({ ...session(), ...patch }).success).toBe(false);
  });
  it.each([
    { values: { reps: 1.5 } },
    { values: { weight: Infinity } },
    { values: { RPE: 11 } },
    { values: { notes: 'x'.repeat(2001) } },
    { values: { reps: null } },
    { exercisePosition: 100 },
    { setIndex: -1 },
    { values: { done: false }, logFields: ['done'] },
    { values: { notes: ' ' }, logFields: ['notes'] },
  ])('rejects invalid set %j', (patch) => {
    expect(setLogRecord.safeParse({ ...set(), ...patch }).success).toBe(false);
  });
  it('accepts rest sessions, zero values, notes-only and done-only logs', () => {
    expect(
      workoutSessionRecord.safeParse({
        ...session(),
        snapshot: { ...snapshot, restDay: true, exercises: [] },
      }).success,
    ).toBe(true);
    for (const patch of [
      { logFields: ['reps', 'weight'], values: { reps: 0, weight: 0 } },
      { logFields: ['notes'], values: { notes: 'Mobility complete' } },
      { logFields: ['done'], values: { done: true } },
    ])
      expect(setLogRecord.safeParse({ ...set(), ...patch }).success).toBe(true);
  });

  it('accepts left and right reps only when reps is the lower side', () => {
    const logFields = ['reps', 'weight', 'sides'];
    const check = (values: object, fields = logFields) =>
      setLogRecord.safeParse({ ...set(), logFields: fields, values }).success;
    expect(check({ repsLeft: 10, repsRight: 8, reps: 8, weight: 20 })).toBe(true);
    expect(check({ repsLeft: 10, weight: 20 })).toBe(true);
    expect(check({ repsLeft: 10, repsRight: 8, reps: 10 })).toBe(false);
    expect(check({ repsLeft: 10, reps: 10 })).toBe(false);
    expect(check({ repsLeft: 10, repsRight: 8, reps: 8 }, ['reps', 'weight'])).toBe(false);
    expect(check({ weight: 20 }, ['weight', 'sides'])).toBe(false);
  });
});
