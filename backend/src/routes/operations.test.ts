import { Writable } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { createLogger } from '../lib/logger.js';
import { openTestDatabase, resetTables } from '../test/db.js';
import { signInAs } from '../test/people.js';

// What keeps a public server healthy: request limits, app error reports and the public pages.

const database = openTestDatabase();
let clock = Date.parse('2026-12-29T10:00:00Z');
const logged: string[] = [];
const log = new Writable({
  write(chunk, _encoding, done) {
    logged.push(String(chunk));
    done();
  },
});
function appWith(env: NodeJS.ProcessEnv = {}) {
  const config = loadConfig({ JWT_SECRET: 's'.repeat(40), AUTH_DEV_LOGIN: 'true', ...env });
  return createApp(config, createLogger(config, log), {
    db: database.db,
    now: () => new Date(clock),
    verifyGoogle: async () => {
      throw new Error('not used');
    },
  });
}

beforeEach(async () => {
  logged.length = 0;
  clock += 10 * 60_000;
  await resetTables(database);
});
afterAll(() => database.close());

describe('request limits', () => {
  const attempt = (app: ReturnType<typeof appWith>, address: string) =>
    request(app).post('/auth/refresh').set('X-Forwarded-For', address).send({ refreshToken: 'x' });

  it('stops endless sign-in attempts from one address, for a minute', async () => {
    const app = appWith({ TRUST_PROXY: '1' });
    for (let n = 0; n < 60; n += 1) await attempt(app, '10.0.0.1').expect(401);
    const refused = await attempt(app, '10.0.0.1').expect(429);
    expect(refused.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    await attempt(app, '10.0.0.2').expect(401);
    clock += 60_000;
    await attempt(app, '10.0.0.1').expect(401);
  });

  it('does not believe a claimed address when no proxy is in front', async () => {
    const app = appWith();
    for (let n = 0; n < 60; n += 1) await attempt(app, `10.0.0.${n}`).expect(401);
    await attempt(app, '10.0.0.99').expect(429);
  });
});

describe('POST /app-errors', () => {
  const problem = {
    type: 'TypeError',
    message: 'undefined is not a function',
    stack: 'at Home (index.android.bundle:1:200)',
    fatal: true,
    at: '2026-12-29T09:59:00.000Z',
    app: '1.0.0 (3)',
    platform: 'android 16',
  };

  it('logs the problem for the maintainer and nothing about the person', async () => {
    const app = appWith();
    const james = await signInAs(app, 'james');
    await james.call('post', '/app-errors').send(problem).expect(204);
    const line = logged.find((entry) => entry.includes('app error'))!;
    expect(JSON.parse(line).appError).toEqual(problem);
    expect(line).not.toContain('james');
  });

  it('needs a sign-in and refuses extra fields', async () => {
    const app = appWith();
    await request(app).post('/app-errors').send(problem).expect(401);
    const james = await signInAs(app, 'james');
    await james
      .call('post', '/app-errors')
      .send({ ...problem, screen: 'my notes' })
      .expect(400);
  });
});

describe('public pages', () => {
  it('names the AI company only when there is a coach', async () => {
    const coach = {
      COACH_BASE_URL: 'https://ai.example/v1',
      COACH_MODEL: 'm',
      COACH_PROVIDER_NAME: 'Example <AI>',
      SUPPORT_EMAIL: 'help@example.com',
    };
    const withCoach = await request(appWith(coach)).get('/privacy').expect(200);
    expect(withCoach.type).toBe('text/html');
    expect(withCoach.text).toContain('Example &lt;AI&gt;');
    expect(withCoach.text).toContain('mailto:help@example.com');
    const without = await request(appWith()).get('/privacy').expect(200);
    expect(without.text).toContain('nothing is sent to an AI company');
  });

  it('explains deletion to people without the app', async () => {
    const { text } = await request(appWith()).get('/delete-account').expect(200);
    expect(text).toContain('Type DELETE');
  });
});
