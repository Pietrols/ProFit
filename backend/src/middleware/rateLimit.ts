import type { Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors.js';

type Options = {
  max: number; // requests allowed per window
  windowMs: number;
  now: () => Date;
  keyOf: (req: Request, res: Response) => string;
};

// Counts requests per key in memory. One server process is all ProFit runs, so nothing has to be
// shared; a restart only forgets the current window.
export function rateLimit({ max, windowMs, now, keyOf }: Options): RequestHandler {
  let counts = new Map<string, number>();
  let windowEnds = 0;
  return (req, res, next) => {
    const time = now().getTime();
    if (time >= windowEnds) {
      counts = new Map();
      windowEnds = time + windowMs;
    }
    const key = keyOf(req, res);
    const used = (counts.get(key) ?? 0) + 1;
    counts.set(key, used);
    if (used <= max) return next();
    res.set('Retry-After', String(Math.ceil((windowEnds - time) / 1000)));
    next(new AppError(429, 'TOO_MANY_REQUESTS', 'That is a lot at once. Wait a minute.'));
  };
}
