import type { Express } from 'express';
import request from 'supertest';
import { createApp, type AppDeps } from '../app.js';
import { loadConfig } from '../config.js';
import { unauthorized } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';

// An app with developer sign-in, and people who are signed in to it.
export function testApp(deps: Omit<AppDeps, 'verifyGoogle'>): Express {
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 's'.repeat(40),
    AUTH_DEV_LOGIN: 'true',
  });
  return createApp(config, createLogger(config), {
    ...deps,
    verifyGoogle: async () => {
      throw unauthorized('GOOGLE_TOKEN_INVALID', 'not used');
    },
  });
}

export async function signInAs(app: Express, name: string) {
  const { body } = await request(app)
    .post('/auth/dev')
    .send({ email: `${name}@example.com`, name });
  const call = (method: 'get' | 'put' | 'post' | 'delete' | 'patch', path: string) =>
    request(app)[method](path).set('Authorization', `Bearer ${body.session.accessToken}`);
  return { id: body.user.id as string, refreshToken: body.session.refreshToken as string, call };
}
export type Person = Awaited<ReturnType<typeof signInAs>>;

export const testId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
