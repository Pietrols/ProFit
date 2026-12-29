import { Router } from 'express';
import { askInput, checkinInput, estimateInput, planInput, reviewInput } from '../coach/schemas.js';
import * as coach from '../coach/service.js';
import { parseInput } from '../lib/validation.js';
import { currentUserId } from '../middleware/auth.js';

// The AI coach. Mounted behind requireAuth. Every answer is a proposal: nothing here writes to the
// user's plans or logs.
export function coachRouter(deps: coach.CoachDeps): Router {
  const router = Router();

  router.get('/status', async (_req, res) => {
    res.json(await coach.coachStatus(deps, currentUserId(res)));
  });
  router.post('/ask', async (req, res) => {
    res.json(await coach.ask(deps, currentUserId(res), parseInput(askInput, req.body)));
  });
  router.post('/plan', async (req, res) => {
    const { request } = parseInput(planInput, req.body);
    res.json(await coach.proposePlan(deps, currentUserId(res), request));
  });
  router.post('/review', async (req, res) => {
    const { declined } = parseInput(reviewInput, req.body);
    res.json(await coach.review(deps, currentUserId(res), declined));
  });
  router.post('/estimate', async (req, res) => {
    const { food } = parseInput(estimateInput, req.body);
    res.json(await coach.estimateFood(deps, currentUserId(res), food));
  });
  router.post('/checkin', async (req, res) => {
    const { kind } = parseInput(checkinInput, req.body);
    res.json(await coach.checkIn(deps, currentUserId(res), kind));
  });
  return router;
}
