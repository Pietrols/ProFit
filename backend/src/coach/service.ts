import { and, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../db/client.js';
import { coachUsage, profiles } from '../db/schema.js';
import { AppError, badRequest } from '../lib/errors.js';
import { describeContext, readCoachContext, type CoachContext } from './context.js';
import { exerciseMenu } from './library.js';
import { CHECKIN_TASKS, ESTIMATE_TASK, planTask, reviewTask, systemPrompt } from './prompts.js';
import { ProviderError, type ChatMessage, type CoachProvider } from './provider.js';
import {
  estimateOutput,
  planOutput,
  readJson,
  reviewOutput,
  tidyText,
  type askInput,
} from './schemas.js';

export type CoachDeps = {
  db: Db;
  provider: CoachProvider | null; // null: no provider is set up on this server.
  dailyLimit: number;
  now: () => Date;
  // Told only the kind of failure, never the text.
  onProviderError: (reason: string) => void;
};

const unavailable = () =>
  new AppError(503, 'COACH_UNAVAILABLE', 'The coach cannot answer right now. Try again later.');

export async function coachStatus({ db, provider, dailyLimit, now }: CoachDeps, userId: string) {
  const [profile] = await db
    .select({ enabled: profiles.coachEnabled })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  const [usage] = await db
    .select({ requests: coachUsage.requests })
    .from(coachUsage)
    .where(and(eq(coachUsage.userId, userId), eq(coachUsage.day, dayOf(now()))));
  return {
    available: provider !== null,
    enabled: profile?.enabled ?? false,
    remaining: Math.max(0, dailyLimit - (usage?.requests ?? 0)),
  };
}
const dayOf = (now: Date) => now.toISOString().slice(0, 10);

// Checks consent, counts the request, then runs it. The count happens before the call in one
// statement, so parallel requests cannot slip past the limit. A provider failure gives it back.
async function withCoach<T>(
  deps: CoachDeps,
  userId: string,
  run: (provider: CoachProvider, context: CoachContext) => Promise<T>,
): Promise<T> {
  const { db, provider, dailyLimit, now, onProviderError } = deps;
  if (!provider) throw unavailable();
  const context = await readCoachContext(db, userId, now());
  if (!context.profile.coachEnabled)
    throw new AppError(403, 'COACH_OFF', 'Turn the coach on before using it.');
  const day = dayOf(now());
  const counted = await db
    .insert(coachUsage)
    .values({ userId, day, requests: 1 })
    .onConflictDoUpdate({
      target: [coachUsage.userId, coachUsage.day],
      set: { requests: sql`${coachUsage.requests} + 1` },
      setWhere: sql`${coachUsage.requests} < ${dailyLimit}`,
    })
    .returning({ requests: coachUsage.requests });
  if (!counted.length)
    throw new AppError(429, 'COACH_LIMIT', 'That is all for today. The coach is back tomorrow.');
  try {
    return await run(provider, context);
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    onProviderError(error.reason);
    await db
      .update(coachUsage)
      .set({ requests: sql`GREATEST(0, ${coachUsage.requests} - 1)` })
      .where(and(eq(coachUsage.userId, userId), eq(coachUsage.day, day)));
    throw unavailable();
  }
}

// Asks for JSON, checks it, and gives the model one chance to fix what was wrong.
async function askForJson<S extends z.ZodType>(
  provider: CoachProvider,
  system: string,
  request: string,
  schema: S,
  maxTokens: number,
): Promise<z.infer<S>> {
  const messages: ChatMessage[] = [{ role: 'user', content: request }];
  for (let attempt = 1; ; attempt += 1) {
    const answer = await provider.complete({ system, messages, json: true, maxTokens });
    const parsed = schema.safeParse(readJson(answer));
    if (parsed.success) return parsed.data;
    if (attempt === 2)
      throw new AppError(
        502,
        'COACH_CONFUSED',
        'The coach gave an answer ProFit could not use. Try saying it another way.',
      );
    const problems = parsed.error.issues
      .slice(0, 8)
      .map((issue) => `${issue.path.join('.') || 'answer'}: ${issue.message}`);
    messages.push(
      { role: 'assistant', content: answer.slice(0, 6000) },
      {
        role: 'user',
        content: `Fix these problems and send the whole JSON again:\n${problems.join('\n')}`,
      },
    );
  }
}

export function ask(deps: CoachDeps, userId: string, input: z.infer<typeof askInput>) {
  return withCoach(deps, userId, async (provider, context) => {
    const reply = await provider.complete({
      system: systemPrompt(context, describeContext(context), 'Task: answer their question.'),
      messages: [...input.history, { role: 'user', content: input.message }],
      json: false,
      maxTokens: 700,
    });
    return { reply: tidyText(reply).slice(0, 4000) };
  });
}

const usedExercises = (context: CoachContext) =>
  context.plan?.days.flatMap((day) => day.exercises.map((exercise) => exercise.exerciseId)) ?? [];

export function proposePlan(deps: CoachDeps, userId: string, request: string) {
  return withCoach(deps, userId, async (provider, context) => {
    const menu = exerciseMenu(context.profile.trainingPlace, usedExercises(context));
    const system = systemPrompt(context, describeContext(context), planTask(menu));
    return askForJson(provider, system, request, planOutput, 3500);
  });
}

export function review(deps: CoachDeps, userId: string, declined: string[]) {
  return withCoach(deps, userId, async (provider, context) => {
    const exercises = context.plan?.days.flatMap((day) => day.exercises) ?? [];
    if (!exercises.length)
      throw badRequest('Activate a plan with exercises first, then ask for a review.');
    const menu = exerciseMenu(context.profile.trainingPlace, usedExercises(context));
    const system = systemPrompt(context, describeContext(context), reviewTask(menu, declined));
    const known = new Set(exercises.map((exercise) => exercise.id));
    return askForJson(provider, system, 'Review my plan.', reviewOutput(known), 2000);
  });
}

export function estimateFood(deps: CoachDeps, userId: string, food: string) {
  return withCoach(deps, userId, async (provider, context) => {
    // A food name needs none of the person's records, so none are sent.
    const system = systemPrompt(context, 'none needed', ESTIMATE_TASK);
    const { known, ...estimate } = await askForJson(provider, system, food, estimateOutput, 500);
    if (!known) throw badRequest('That does not look like food. Try the name of a dish or drink.');
    return estimate;
  });
}

export function checkIn(deps: CoachDeps, userId: string, kind: keyof typeof CHECKIN_TASKS) {
  return withCoach(deps, userId, async (provider, context) => {
    const message = await provider.complete({
      system: systemPrompt(context, describeContext(context), CHECKIN_TASKS[kind]),
      messages: [{ role: 'user', content: kind === 'daily' ? 'Check in with me.' : 'My week?' }],
      json: false,
      maxTokens: 400,
    });
    return { message: tidyText(message).slice(0, 2000) };
  });
}
