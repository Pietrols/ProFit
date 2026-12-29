import { z } from 'zod';
import { libraryExercise } from './library.js';

// What the app may send, and what the model must send back. Model output is untrusted input.

const text = (max: number) => z.string().trim().min(1).max(max);

export const askInput = z.strictObject({
  message: text(1000),
  history: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: text(4000) }))
    .max(10)
    .default([]),
});
export const planInput = z.strictObject({ request: text(1000) });
export const reviewInput = z.strictObject({ declined: z.array(text(300)).max(30).default([]) });
export const estimateInput = z.strictObject({ food: text(200) });
export const checkinInput = z.strictObject({ kind: z.enum(['daily', 'weekly']) });

// Models use em dashes and stray whitespace whatever they are told. Tidy text, never numbers.
export const tidyText = (value: string) =>
  value
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1 to $2')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/[ \t]+/g, ' ')
    .trim();
const written = (max: number) => z.string().trim().min(1).max(max).transform(tidyText);
const knownExercise = z
  .string()
  .refine((id) => libraryExercise(id) !== null, 'is not in the exercise list');
const optional = (schema: z.ZodNumber) => schema.nullish().transform((value) => value ?? null);

const planExercise = z
  .object({
    exerciseId: knownExercise,
    sets: z.number().int().min(1).max(6),
    targetReps: optional(z.number().int().min(1).max(50)),
    targetTimeSeconds: optional(z.number().int().min(5).max(3600)),
    restSeconds: z.number().int().min(0).max(300).default(60),
  })
  .refine(
    (exercise) => (exercise.targetReps === null) !== (exercise.targetTimeSeconds === null),
    'needs reps or a time, not both',
  );

export const planOutput = z
  .object({
    title: written(80),
    reason: written(600),
    shape: z.enum(['cycle', 'weekly']),
    days: z
      .array(
        z
          .object({
            name: written(80),
            weekday: optional(z.number().int().min(1).max(7)),
            restDay: z.boolean().default(false),
            exercises: z.array(planExercise).max(10).default([]),
          })
          .refine(
            (day) => day.restDay === (day.exercises.length === 0),
            'a training day needs exercises and a rest day has none',
          ),
      )
      .min(1)
      .max(7),
  })
  .refine((plan) => plan.days.some((day) => !day.restDay), 'needs a training day')
  .refine((plan) => {
    if (plan.shape === 'cycle') return true;
    const weekdays = plan.days.map((day) => day.weekday);
    return !weekdays.includes(null) && new Set(weekdays).size === weekdays.length;
  }, 'a weekly plan needs a different weekday for every day');
export type PlanOutput = z.infer<typeof planOutput>;

// planExerciseIds are the ids in the user's own active plan: nothing else can be changed.
export const reviewOutput = (planExerciseIds: ReadonlySet<string>) =>
  z.object({
    summary: written(600),
    changes: z
      .array(
        z
          .object({
            planExerciseId: z
              .string()
              .refine((id) => planExerciseIds.has(id), 'is not in the active plan'),
            action: z.enum(['adjust', 'replace']),
            sets: optional(z.number().int().min(1).max(8)),
            targetReps: optional(z.number().int().min(1).max(50)),
            targetTimeSeconds: optional(z.number().int().min(5).max(3600)),
            restSeconds: optional(z.number().int().min(0).max(600)),
            exerciseId: knownExercise.nullish().transform((value) => value ?? null),
            reason: written(400),
          })
          .refine(
            (change) =>
              change.action === 'replace'
                ? change.exerciseId !== null
                : [
                    change.sets,
                    change.targetReps,
                    change.targetTimeSeconds,
                    change.restSeconds,
                  ].some((value) => value !== null),
            'must change something',
          ),
      )
      .max(5),
  });
export type ReviewOutput = z.infer<ReturnType<typeof reviewOutput>>;

const amount = (max: number) => z.number().min(0).max(max);
export const estimateOutput = z.object({
  known: z.boolean(),
  name: written(80),
  serving: written(200).transform((value) => value.slice(0, 40).trim()),
  kcal: amount(5000),
  proteinG: amount(500),
  carbsG: amount(1000),
  fatG: amount(500),
  fibreG: optional(amount(200)),
  sodiumMg: optional(amount(20000)),
  note: written(300),
});

// Finds the JSON object in an answer that may be wrapped in a code fence or a sentence.
export function readJson(answer: string): unknown {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return null;
  }
}
