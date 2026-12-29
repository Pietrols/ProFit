import { eq } from 'drizzle-orm';
import type { RequestHandler, Response } from 'express';
import { verifyAccessToken } from '../auth/tokens.js';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { unauthorized } from '../lib/errors.js';

// Protects a route: needs "Authorization: Bearer <access token>". Puts the user id on res.locals.
// The account must still exist, so deleting it ends every sign-in at once and not when tokens expire.
export function requireAuth(db: Db, secret: string, now: () => Date): RequestHandler {
  return async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer (.+)$/i.exec(header);
    if (!match?.[1]) return next(unauthorized('UNAUTHENTICATED', 'Sign in to continue.'));
    const userId = await verifyAccessToken(match[1], secret, now());
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) return next(unauthorized('UNAUTHENTICATED', 'Sign in to continue.'));
    res.locals.userId = user.id;
    next();
  };
}

export function currentUserId(res: Response): string {
  const id = res.locals.userId;
  if (typeof id !== 'string') throw unauthorized('UNAUTHENTICATED', 'Sign in to continue.');
  return id;
}
