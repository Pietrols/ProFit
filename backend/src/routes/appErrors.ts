import { Router } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';
import { parseInput } from '../lib/validation.js';

// Unexpected errors from the app. They go to the server's log and nowhere else. The app sends where in
// the code it happened, never what was on screen; the length limits keep it that way.
const reportInput = z.strictObject({
  type: z.string().regex(/^[A-Za-z]{1,40}$/),
  message: z.string().max(200).nullable(),
  stack: z.string().max(4000),
  fatal: z.boolean(),
  at: z.iso.datetime(),
  app: z.string().max(40),
  platform: z.string().max(60),
});

export function appErrorsRouter(logger: Logger): Router {
  const router = Router();
  router.post('/', (req, res) => {
    const appError = parseInput(reportInput, req.body);
    logger.error({ appError }, 'app error');
    res.status(204).end();
  });
  return router;
}
