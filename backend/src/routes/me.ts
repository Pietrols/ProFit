import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { parseInput } from '../lib/validation.js';
import { currentUserId } from '../middleware/auth.js';
import { exportAccount } from '../me/export.js';
import { profilePatchSchema } from '../me/schema.js';
import { deleteAccount, getMe, updateMe } from '../me/service.js';
import type { MediaStore } from '../media/store.js';

// Typed out by the user, so a stray request can never remove an account.
const DeleteBody = z.strictObject({ confirm: z.literal('DELETE') });

export type MeDeps = { db: Db; store: MediaStore; now: () => Date };

// Routes for the signed-in user's own account. Mounted behind requireAuth.
export function meRouter({ db, store, now }: MeDeps): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await getMe(db, currentUserId(res)));
  });

  router.patch('/', async (req, res) => {
    const at = now();
    const patch = parseInput(profilePatchSchema(at), req.body);
    res.json(await updateMe(db, currentUserId(res), patch, at));
  });

  router.get('/export', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await exportAccount(db, currentUserId(res), now()));
  });

  router.delete('/', async (req, res) => {
    parseInput(DeleteBody, req.body);
    await deleteAccount(db, store, currentUserId(res));
    res.status(204).end();
  });

  return router;
}
