import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { GoogleVerifier } from '../auth/google.js';
import { ProviderError, type CoachProvider, type CoachRequest } from '../coach/provider.js';
import { loadConfig } from '../config.js';
import { unauthorized } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { openTestDatabase, resetTables } from '../test/db.js';

const database = openTestDatabase();
const rejectGoogle: GoogleVerifier = async () => {
  throw unauthorized('GOOGLE_TOKEN_INVALID', 'not used');
};
const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 's'.repeat(40),
  AUTH_DEV_LOGIN: 'true',
  COACH_DAILY_LIMIT: '3',
});
const NOW = '2026-10-09T10:00:00Z';

// A stand-in for the AI provider: answers from a list and remembers what it was sent.
const sent: CoachRequest[] = [];
let answers: (string | Error)[] = [];
const fake: CoachProvider = {
  async complete(asked) {
    sent.push(structuredClone(asked));
    const next = answers.shift() ?? 'Keep going.';
    if (next instanceof Error) throw next;
    return next;
  },
};
const build = (coach: CoachProvider | null) =>
  createApp(config, createLogger(config), {
    db: database.db,
    verifyGoogle: rejectGoogle,
    now: () => new Date(NOW),
    coach,
  });
const app = build(fake);

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sync = (n: number) => ({ id: id(n), updatedAt: '2026-10-09T09:00:00.000Z', deletedAt: null });

async function person(name = 'peter', enabled = true, server = app) {
  const signedIn = await request(server)
    .post('/auth/dev')
    .send({ email: `${name}@example.com` });
  const token = signedIn.body.session.accessToken as string;
  const call = (method: 'get' | 'post' | 'patch', path: string, body?: object) => {
    const made = request(server)[method](path).set('Authorization', `Bearer ${token}`);
    return body ? made.send(body) : made;
  };
  if (enabled) await call('patch', '/me', { coachEnabled: true });
  return { call, post: (path: string, body: object) => call('post', `/coach/${path}`, body) };
}

const targets = {
  sets: 3,
  targetReps: 8,
  targetTimeSeconds: null,
  targetDistanceMetres: null,
  restSeconds: 90,
  logFields: ['reps', 'weight'],
};
const records = {
  plans: [{ ...sync(1), name: 'Basics', shape: 'cycle', difficulty: 'standard', active: true }],
  plan_days: [
    { ...sync(2), planId: id(1), position: 0, weekday: null, name: 'Legs', restDay: false },
  ],
  plan_exercises: [
    { ...sync(3), dayId: id(2), exerciseId: 'Barbell_Squat', position: 0, ...targets },
  ],
  workout_sessions: [
    {
      ...sync(4),
      planId: id(1),
      dayId: id(2),
      localDate: '2026-10-07',
      startedAt: '2026-10-07T09:00:00.000Z',
      endedAt: '2026-10-07T10:00:00.000Z',
      status: 'completed',
      notes: 'PRIVATE NOTE',
      easierToday: false,
      snapshot: {
        planName: 'Basics',
        dayName: 'Legs',
        difficulty: 'standard',
        restDay: false,
        exercises: [{ exerciseId: 'Barbell_Squat', name: 'Barbell Squat', ...targets }],
      },
    },
  ],
  set_logs: [
    {
      ...sync(5),
      sessionId: id(4),
      exercisePosition: 0,
      setIndex: 0,
      loggedAt: '2026-10-07T09:10:00.000Z',
      logFields: ['reps', 'weight'],
      values: { reps: 6, weight: 100 },
    },
  ],
};

const plan = (exerciseId = 'Barbell_Squat') => ({
  title: 'Two easy days',
  reason: 'You said you can train twice a week.',
  shape: 'cycle',
  days: [
    {
      name: 'Day A',
      weekday: null,
      restDay: false,
      exercises: [{ exerciseId, sets: 3, targetReps: 8, targetTimeSeconds: null, restSeconds: 60 }],
    },
  ],
});

beforeEach(async () => {
  await resetTables(database);
  sent.length = 0;
  answers = [];
});
afterAll(() => database.close());

describe('consent and limits', () => {
  it('sends nothing until the person turns the coach on', async () => {
    const { call, post } = await person('peter', false);
    const refused = await post('ask', { message: 'Hi' });
    expect([refused.status, refused.body.error.code]).toEqual([403, 'COACH_OFF']);
    expect(sent).toEqual([]);
    expect((await call('get', '/coach/status')).body).toEqual({
      available: true,
      enabled: false,
      remaining: 3,
    });
  });

  it('says so when the server has no provider', async () => {
    const { call, post } = await person('peter', true, build(null));
    expect((await call('get', '/coach/status')).body.available).toBe(false);
    expect((await post('ask', { message: 'Hi' })).status).toBe(503);
  });

  it('holds the daily limit against parallel requests, per person', async () => {
    const { post } = await person();
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => post('ask', { message: 'Hi' })));
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 200, 200, 429, 429]);
    expect(sent).toHaveLength(3);
    expect((await (await person('mary')).post('ask', { message: 'Hi' })).status).toBe(200);
  });

  it('gives the request back when the provider fails', async () => {
    const { call, post } = await person();
    answers = [new ProviderError('http_500')];
    const failed = await post('ask', { message: 'Hi' });
    expect([failed.status, failed.body.error.code]).toEqual([503, 'COACH_UNAVAILABLE']);
    expect((await call('get', '/coach/status')).body.remaining).toBe(3);
  });
});

describe('what the provider sees', () => {
  it('gets training records and never identity, notes or other people', async () => {
    const { call, post } = await person();
    await call('post', '/sync/push', { protocol: 2, changes: records });
    await call('patch', '/me', { displayName: 'Peter Secret', limitations: 'Sore left knee' });
    await (
      await person('mary')
    ).call('post', '/sync/push', {
      protocol: 2,
      changes: {
        weight_entries: [{ ...sync(90), date: '2026-10-08', weightKg: 55.5, note: null }],
      },
    });
    await post('ask', {
      message: 'How did legs go?',
      history: [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi' },
      ],
    });
    const { system, messages } = sent[0]!;
    expect(system).toContain('6 reps, 100 kg');
    expect(system).toContain('Sore left knee');
    for (const secret of ['Peter Secret', 'example.com', 'PRIVATE NOTE', '55.5'])
      expect(system).not.toContain(secret);
    expect(messages.map((message) => message.content)).toEqual(['Hello', 'Hi', 'How did legs go?']);
  });

  it('sends no records at all to estimate a food', async () => {
    const { call, post } = await person();
    await call('post', '/sync/push', { protocol: 2, changes: records });
    answers = [
      JSON.stringify({
        known: true,
        name: 'Nshima',
        serving: '2 lumps, about 300 g, freshly cooked at home',
        kcal: 350,
        proteinG: 8,
        carbsG: 76,
        fatG: 1.5,
        note: 'Assumed white maize meal.',
      }),
    ];
    const { body } = await post('estimate', { food: 'nshima' });
    expect(body).toMatchObject({ name: 'Nshima', kcal: 350, fibreG: null, sodiumMg: null });
    expect(body.serving.length).toBeLessThanOrEqual(40);
    expect(sent[0]!.system).not.toContain('Barbell');
    answers = [
      JSON.stringify({
        known: false,
        name: 'Chair',
        serving: 'one',
        kcal: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        note: 'Not food.',
      }),
    ];
    expect((await post('estimate', { food: 'a chair' })).status).toBe(400);
  });

  it('tells the model when someone is under 18', async () => {
    const { call, post } = await person();
    await call('patch', '/me', { birthYear: 2010 });
    await post('checkin', { kind: 'daily' });
    expect(sent[0]!.system).toContain('This person is under 18.');
  });
});

describe('plans and reviews', () => {
  it('returns a plan built only from library exercises', async () => {
    const { post } = await person();
    answers = [`\`\`\`json\n${JSON.stringify(plan())}\n\`\`\``];
    const { status, body } = await post('plan', { request: 'Two days a week' });
    expect(status).toBe(200);
    expect(body).toMatchObject(plan());
  });

  it('gives an invented exercise one chance to be fixed, then refuses the plan', async () => {
    const { post } = await person();
    answers = [JSON.stringify(plan('Moon_Press')), JSON.stringify(plan())];
    expect((await post('plan', { request: 'Two days' })).status).toBe(200);
    expect(sent[1]!.messages.at(-1)!.content).toContain('is not in the exercise list');
    answers = [JSON.stringify(plan('Moon_Press')), 'Sorry, I cannot.'];
    const refused = await post('plan', { request: 'Two days' });
    expect([refused.status, refused.body.error.code]).toEqual([502, 'COACH_CONFUSED']);
  });

  it('drops a weight the model slips in', async () => {
    const { post } = await person();
    const heavy = plan();
    Object.assign(heavy.days[0]!.exercises[0]!, { weight: 200, targetWeightKg: 200 });
    answers = [JSON.stringify(heavy)];
    const { body } = await post('plan', { request: 'Two days' });
    expect(JSON.stringify(body)).not.toContain('200');
  });

  it('reviews only exercises in the active plan and passes on what was declined', async () => {
    const { call, post } = await person();
    expect((await post('review', { declined: [] })).status).toBe(400);
    await call('post', '/sync/push', { protocol: 2, changes: records });
    const change = (planExerciseId: string) => ({
      planExerciseId,
      action: 'adjust',
      targetReps: 6,
      reason: 'You got 6 of 8 reps at 100 kg on 7 October.',
    });
    answers = [
      JSON.stringify({ summary: 'Steady.', changes: [change(id(99))] }),
      JSON.stringify({ summary: 'Steady.', changes: [change(id(3))] }),
    ];
    const { body } = await post('review', { declined: ['More leg days'] });
    expect(body.changes).toEqual([
      {
        ...change(id(3)),
        sets: null,
        targetTimeSeconds: null,
        restSeconds: null,
        exerciseId: null,
      },
    ]);
    expect(sent[0]!.system).toContain('- More leg days');
    expect(sent[1]!.messages.at(-1)!.content).toContain('is not in the active plan');
  });
});
