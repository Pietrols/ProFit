import { Router } from 'express';
import { z } from 'zod';
import * as safety from '../community/safety.js';
import { feedQuery, profileInput, reportInput, shareInput } from '../community/schemas.js';
import * as community from '../community/service.js';
import type { Db } from '../db/client.js';
import { parseInput } from '../lib/validation.js';
import { currentUserId } from '../middleware/auth.js';

const Params = z.object({ id: z.uuid() });

// Profiles, shares, likes and follows. Mounted behind requireAuth.
export function communityRouter(db: Db, now: () => Date): Router {
  const router = Router();
  const idOf = (params: unknown) => parseInput(Params, params).id;

  router.get('/profile', async (_req, res) => {
    res.json(await community.getOwnProfile(db, currentUserId(res)));
  });
  router.put('/profile', async (req, res) => {
    const input = parseInput(profileInput, req.body);
    res.json(await community.saveOwnProfile(db, currentUserId(res), input, now()));
  });

  router.get('/feed', async (req, res) => {
    res.json(await community.getFeed(db, currentUserId(res), parseInput(feedQuery, req.query)));
  });
  router.post('/shares', async (req, res) => {
    const input = parseInput(shareInput, req.body);
    res.status(201).json(await community.createShare(db, currentUserId(res), input, now()));
  });
  router.get('/shares/:id', async (req, res) => {
    res.json(await community.getShare(db, currentUserId(res), idOf(req.params)));
  });
  router.delete('/shares/:id', async (req, res) => {
    await community.deleteShare(db, currentUserId(res), idOf(req.params));
    res.status(204).end();
  });
  router.put('/shares/:id/like', async (req, res) => {
    res.json(await community.setLike(db, currentUserId(res), idOf(req.params), true));
  });
  router.delete('/shares/:id/like', async (req, res) => {
    res.json(await community.setLike(db, currentUserId(res), idOf(req.params), false));
  });

  router.get('/people/:id', async (req, res) => {
    res.json(await community.getPerson(db, currentUserId(res), idOf(req.params)));
  });
  router.put('/people/:id/follow', async (req, res) => {
    res.json(await community.setFollow(db, currentUserId(res), idOf(req.params), true));
  });
  router.delete('/people/:id/follow', async (req, res) => {
    res.json(await community.setFollow(db, currentUserId(res), idOf(req.params), false));
  });

  router.get('/blocks', async (_req, res) => {
    res.json({ people: await safety.listBlocked(db, currentUserId(res)) });
  });
  router.put('/people/:id/block', async (req, res) => {
    await safety.setBlock(db, currentUserId(res), idOf(req.params), true);
    res.status(204).end();
  });
  router.delete('/people/:id/block', async (req, res) => {
    await safety.setBlock(db, currentUserId(res), idOf(req.params), false);
    res.status(204).end();
  });
  router.post('/reports', async (req, res) => {
    await safety.report(db, currentUserId(res), parseInput(reportInput, req.body), now());
    res.status(204).end();
  });
  return router;
}
