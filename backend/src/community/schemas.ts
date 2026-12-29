import { z } from 'zod';
import { REPORT_REASONS } from '../db/schema.js';
import { CATEGORIES, EQUIPMENT, MUSCLES, progressionRule, TRACKING } from '../sync/collections.js';
import { exerciseTargetFields, name } from '../sync/wireFields.js';

// What may be shared. Mirrored in mobile/src/features/community/bundle.ts.
// strictObject matters here: an unexpected field (a weight, a note) is refused, never published.

const line = (max: number) => z.string().trim().max(max);
const customRef = /^custom:\d{1,2}$/;

const bundleExercise = z.strictObject({
  // A built-in exercise id, or custom:N for the Nth entry of customExercises.
  ref: z.union([z.string().regex(customRef), z.string().regex(/^[A-Za-z0-9_-]{1,100}$/)]),
  ...exerciseTargetFields,
  progression: progressionRule.nullable(),
});
const bundleDay = z
  .strictObject({
    name,
    weekday: z.number().int().min(1).max(7).nullable(),
    restDay: z.boolean(),
    exercises: z.array(bundleExercise).max(40),
  })
  .refine((day) => !day.restDay || day.exercises.length === 0, 'a rest day has no exercises');
const bundleCustomExercise = z.strictObject({
  name,
  category: z.enum(CATEGORIES),
  equipment: z.enum(EQUIPMENT).nullable(),
  primaryMuscles: z.array(z.enum(MUSCLES)).min(1).max(4),
  secondaryMuscles: z.array(z.enum(MUSCLES)).max(6),
  tracking: z.enum(TRACKING),
  instructions: line(2000).nullable(),
  photoId: z.uuid().nullable(),
});

export const bundleSchema = z
  .strictObject({
    version: z.literal(1),
    shape: z.enum(['cycle', 'weekly']),
    difficulty: z.enum(['gentle', 'standard', 'hard']),
    days: z.array(bundleDay).min(1).max(31),
    customExercises: z.array(bundleCustomExercise).max(50),
  })
  .refine(
    (bundle) => bundle.days.some((day) => day.exercises.length > 0),
    'share at least one exercise',
  )
  .refine(
    (bundle) =>
      bundle.days.every((day) =>
        day.exercises.every(
          ({ ref }) =>
            !ref.startsWith('custom:') || Number(ref.slice(7)) < bundle.customExercises.length,
        ),
      ),
    'every custom exercise must be included',
  );
export type Bundle = z.infer<typeof bundleSchema>;

export const shareInput = z
  .strictObject({
    id: z.uuid(),
    kind: z.enum(['plan', 'workout']),
    title: name,
    note: line(280),
    content: bundleSchema,
  })
  .refine(
    (share) => share.kind === 'plan' || share.content.days.length === 1,
    'a workout is one day',
  );
export type ShareInput = z.infer<typeof shareInput>;

export const profileInput = z
  .strictObject({
    isPublic: z.boolean(),
    showGoal: z.boolean(),
    bio: line(160),
    photoId: z.uuid().nullable(),
    rulesAccepted: z.boolean(),
  })
  .refine((input) => !input.isPublic || input.rulesAccepted, 'accept the community rules first');
export type ProfileInput = z.infer<typeof profileInput>;

// A report about a share or a person points at it. A coach answer lives only on the phone, so its
// text is sent along.
const reportFields = {
  id: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  note: line(500),
};
export const reportInput = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('share'), targetId: z.uuid(), ...reportFields }),
  z.strictObject({ kind: z.literal('person'), targetId: z.uuid(), ...reportFields }),
  z.strictObject({ kind: z.literal('coach'), text: line(4000).min(1), ...reportFields }),
]);
export type ReportInput = z.infer<typeof reportInput>;

export const feedQuery = z.object({
  scope: z.enum(['everyone', 'following']).default('everyone'),
  kind: z.enum(['plan', 'workout']).optional(),
  q: z.string().trim().max(80).default(''),
  // The last item already shown, as "createdAt_id".
  cursor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z_[0-9a-f-]{36}$/)
    .optional(),
});
export type FeedQuery = z.infer<typeof feedQuery>;
