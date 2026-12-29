import {
  bigint,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// The values here are the API's values too, so the Zod schemas build their enums from these lists.
export const GOALS = [
  'weight_loss',
  'bodybuilding',
  'calisthenics',
  'athlete',
  'powerlifting',
  'general_fitness',
] as const;
export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const TRAINING_PLACES = ['home', 'gym', 'both'] as const;
export const SEXES = ['female', 'male'] as const;
export const UNIT_SYSTEMS = ['metric', 'imperial'] as const;
export const NUTRITION_DEPTHS = ['simple', 'standard', 'detailed'] as const;
export const COACH_TONES = ['friendly', 'direct', 'calm'] as const;
export const ONBOARDING_STATUSES = ['pending', 'completed', 'skipped'] as const;

export const goalEnum = pgEnum('goal', GOALS);
export const experienceEnum = pgEnum('experience', EXPERIENCE_LEVELS);
export const trainingPlaceEnum = pgEnum('training_place', TRAINING_PLACES);
export const sexEnum = pgEnum('sex', SEXES);
export const unitSystemEnum = pgEnum('unit_system', UNIT_SYSTEMS);
export const onboardingStatusEnum = pgEnum('onboarding_status', ONBOARDING_STATUSES);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

// One row per Google account. google_sub is Google's permanent id for the account;
// the email can change, so it is never used to find a user.
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  googleSub: text('google_sub').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  avatarUrl: text('avatar_url'),
  ...timestamps,
});

// What the user tells ProFit about themselves. Everything except the unit system and onboarding
// status is optional, because onboarding can be skipped and filled in later.
export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  goal: goalEnum('goal'),
  experience: experienceEnum('experience'),
  trainingPlace: trainingPlaceEnum('training_place'),
  unitSystem: unitSystemEnum('unit_system').notNull().default('metric'),
  // Birth year rather than age, so it never goes out of date.
  birthYear: integer('birth_year'),
  sex: sexEnum('sex'),
  heightCm: real('height_cm'),
  daysPerWeek: smallint('days_per_week'),
  limitations: text('limitations'),
  nutritionDepth: text('nutrition_depth', { enum: NUTRITION_DEPTHS }).notNull().default('simple'),
  // The user's own daily calories. Null means the app works one out from the profile.
  calorieTarget: integer('calorie_target'),
  // Off until the user has read what is shared with the AI provider and turned it on.
  coachEnabled: boolean('coach_enabled').notNull().default(false),
  coachTone: text('coach_tone', { enum: COACH_TONES }).notNull().default('friendly'),
  onboardingStatus: onboardingStatusEnum('onboarding_status').notNull().default('pending'),
  ...timestamps,
});

// Refresh tokens are stored as SHA-256 hashes only. A family is one chain of rotated tokens that
// started from a single sign-in; reusing an old token revokes the whole family.
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('refresh_tokens_family_idx').on(t.familyId),
    index('refresh_tokens_user_idx').on(t.userId),
  ],
);

// Every write to a synced table takes the next number from this one sequence. A phone asks for
// "everything after version N", so one number covers every synced table.
export const syncVersionSeq = pgSequence('sync_version_seq');

// Columns every synced table has. id is made on the phone; updated_at is the phone's edit time and
// decides which copy wins a merge; deleted_at marks a delete so it can sync to other phones.
const syncColumns = {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  version: bigint('version', { mode: 'number' }).notNull(),
};

// Body-weight log: one weigh-in per user per day (the phone derives the id from user and date).
export const weightEntries = pgTable(
  'weight_entries',
  {
    ...syncColumns,
    date: date('date', { mode: 'string' }).notNull(),
    weightKg: doublePrecision('weight_kg').notNull(),
    note: text('note'),
  },
  (t) => [index('weight_entries_user_version_idx').on(t.userId, t.version)],
);

// Exercises a user made themselves. Built-in exercises live in the app, not here.
export const customExercises = pgTable(
  'custom_exercises',
  {
    ...syncColumns,
    name: text('name').notNull(),
    category: text('category').notNull(),
    equipment: text('equipment'),
    primaryMuscles: text('primary_muscles').array().notNull(),
    secondaryMuscles: text('secondary_muscles').array().notNull(),
    tracking: text('tracking').notNull(),
    instructions: text('instructions'),
    photoId: uuid('photo_id'),
  },
  (t) => [index('custom_exercises_user_version_idx').on(t.userId, t.version)],
);

// A starred exercise. The phone derives the id from user and exercise, so starring the same exercise
// on two phones is one row; un-starring sets deleted_at.
export const exerciseFavourites = pgTable(
  'exercise_favourites',
  {
    ...syncColumns,
    exerciseId: text('exercise_id').notNull(),
  },
  (t) => [index('exercise_favourites_user_version_idx').on(t.userId, t.version)],
);

// Uploaded images. The file lives on disk under MEDIA_DIR; this row says whose it is and what it is.
export const media = pgTable('media', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),
  bytes: integer('bytes').notNull(),
  // Null retains the original owner/id file path for existing uploads.
  fileRevision: text('file_revision'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type RefreshToken = typeof refreshTokens.$inferSelect;
export type WeightEntry = typeof weightEntries.$inferSelect;

// Soft references allow independently synced children to arrive before their parents.
export const plans = pgTable(
  'plans',
  {
    ...syncColumns,
    name: text('name').notNull(),
    shape: text('shape').notNull(),
    difficulty: text('difficulty').notNull(),
    active: boolean('active').notNull(),
  },
  (t) => [index('plans_user_version_idx').on(t.userId, t.version)],
);
export const planDays = pgTable(
  'plan_days',
  {
    ...syncColumns,
    planId: uuid('plan_id').notNull(),
    position: integer('position').notNull(),
    weekday: integer('weekday'),
    name: text('name').notNull(),
    restDay: boolean('rest_day').notNull(),
  },
  (t) => [index('plan_days_user_version_idx').on(t.userId, t.version)],
);
export const planExercises = pgTable(
  'plan_exercises',
  {
    ...syncColumns,
    dayId: uuid('day_id').notNull(),
    exerciseId: text('exercise_id').notNull(),
    position: integer('position').notNull(),
    sets: integer('sets').notNull(),
    targetReps: integer('target_reps'),
    targetTimeSeconds: integer('target_time_seconds'),
    targetDistanceMetres: doublePrecision('target_distance_metres'),
    restSeconds: integer('rest_seconds').notNull(),
    logFields: text('log_fields').array().notNull(),
    targetWeightKg: doublePrecision('target_weight_kg'),
    progression: jsonb('progression'),
  },
  (t) => [index('plan_exercises_user_version_idx').on(t.userId, t.version)],
);
export const dailyHabit = pgTable(
  'daily_habit',
  {
    ...syncColumns,
    exerciseIds: text('exercise_ids').array().notNull(),
  },
  (t) => [index('daily_habit_user_version_idx').on(t.userId, t.version)],
);

// What was ticked off on one day. The phone derives the id from user and date.
export const habitLogs = pgTable(
  'habit_logs',
  {
    ...syncColumns,
    date: date('date', { mode: 'string' }).notNull(),
    targetIds: text('target_ids').array().notNull(),
    doneIds: text('done_ids').array().notNull(),
  },
  (t) => [index('habit_logs_user_version_idx').on(t.userId, t.version)],
);

// Nutrients for one serving. Null means unknown, which is not the same as zero.
const nutrientColumns = {
  kcal: doublePrecision('kcal').notNull(),
  proteinG: doublePrecision('protein_g'),
  carbsG: doublePrecision('carbs_g'),
  fatG: doublePrecision('fat_g'),
  fibreG: doublePrecision('fibre_g'),
  sodiumMg: doublePrecision('sodium_mg'),
};

export const usualFoods = pgTable(
  'usual_foods',
  {
    ...syncColumns,
    name: text('name').notNull(),
    serving: text('serving').notNull(),
    ...nutrientColumns,
  },
  (t) => [index('usual_foods_user_version_idx').on(t.userId, t.version)],
);

// An entry copies its food, so later edits to a usual food never change a logged day.
export const mealEntries = pgTable(
  'meal_entries',
  {
    ...syncColumns,
    date: date('date', { mode: 'string' }).notNull(),
    meal: text('meal').notNull(),
    name: text('name').notNull(),
    serving: text('serving').notNull(),
    quantity: doublePrecision('quantity').notNull(),
    ...nutrientColumns,
    usualFoodId: uuid('usual_food_id'),
    source: text('source').notNull(),
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('meal_entries_user_version_idx').on(t.userId, t.version)],
);

export const waterDays = pgTable(
  'water_days',
  {
    ...syncColumns,
    date: date('date', { mode: 'string' }).notNull(),
    millilitres: integer('millilitres').notNull(),
  },
  (t) => [index('water_days_user_version_idx').on(t.userId, t.version)],
);

// Snapshots keep history independent of later plan edits. References remain soft for sync.
export const workoutSessions = pgTable(
  'workout_sessions',
  {
    ...syncColumns,
    planId: uuid('plan_id').notNull(),
    dayId: uuid('day_id').notNull(),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    status: text('status').notNull(),
    notes: text('notes').notNull(),
    easierToday: boolean('easier_today').notNull(),
    snapshot: jsonb('snapshot').notNull(),
  },
  (t) => [index('workout_sessions_user_version_idx').on(t.userId, t.version)],
);
export const setLogs = pgTable(
  'set_logs',
  {
    ...syncColumns,
    sessionId: uuid('session_id').notNull(),
    exercisePosition: integer('exercise_position'),
    setIndex: integer('set_index').notNull(),
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull(),
    logFields: text('log_fields').array().notNull(),
    values: jsonb('values').notNull(),
    itemId: uuid('item_id'),
    side: text('side'),
    targetsAtPerformance: jsonb('targets_at_performance'),
  },
  (t) => [index('set_logs_user_version_idx').on(t.userId, t.version)],
);

// One exercise occurrence. Display order does not determine a performed result's identity.
export const sessionItems = pgTable(
  'session_items',
  {
    ...syncColumns,
    sessionId: uuid('session_id').notNull(),
    origin: text('origin').notNull(),
    originalPosition: integer('original_position'),
    replacesItemId: uuid('replaces_item_id'),
    position: integer('position').notNull(),
    state: text('state').notNull(),
    reason: text('reason'),
    exercise: jsonb('exercise').notNull(),
  },
  (t) => [index('session_items_user_version_idx').on(t.userId, t.version)],
);

// Community tables are server-only: they are read online and never synced to phones.
// No row, or is_public false, means the person cannot be found by anyone else.
export const communityProfiles = pgTable('community_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  isPublic: boolean('is_public').notNull().default(false),
  showGoal: boolean('show_goal').notNull().default(false),
  bio: text('bio').notNull().default(''),
  photoId: uuid('photo_id').references(() => media.id, { onDelete: 'set null' }),
  // When the person agreed to the community rules. Needed before a profile can be public.
  rulesAcceptedAt: timestamp('rules_accepted_at', { withTimezone: true }),
  // Set by a moderator: hides the person and stops them going public again.
  removedAt: timestamp('removed_at', { withTimezone: true }),
  ...timestamps,
});

// A frozen copy of a plan or one workout. The phone makes the id, so a retry never posts twice.
export const shares = pgTable(
  'shares',
  {
    id: uuid('id').primaryKey(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['plan', 'workout'] }).notNull(),
    title: text('title').notNull(),
    note: text('note').notNull(),
    content: jsonb('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).notNull(),
  },
  (t) => [
    index('shares_created_idx').on(t.createdAt, t.id),
    index('shares_author_idx').on(t.authorId, t.createdAt),
  ],
);

// The photos a share lets other people read.
export const shareMedia = pgTable(
  'share_media',
  {
    shareId: uuid('share_id')
      .notNull()
      .references(() => shares.id, { onDelete: 'cascade' }),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => media.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.shareId, t.mediaId] }),
    index('share_media_media_idx').on(t.mediaId),
  ],
);

export const shareLikes = pgTable(
  'share_likes',
  {
    shareId: uuid('share_id')
      .notNull()
      .references(() => shares.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.shareId, t.userId] }),
    index('share_likes_user_idx').on(t.userId),
  ],
);

export const follows = pgTable(
  'follows',
  {
    followerId: uuid('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followedId: uuid('followed_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followedId] }),
    index('follows_followed_idx').on(t.followedId),
  ],
);

// How many coach requests someone made on one UTC day. Holds no content.
export const coachUsage = pgTable(
  'coach_usage',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    requests: integer('requests').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

// Two people who should not see each other. It works in both directions, whoever made it.
export const blocks = pgTable(
  'blocks',
  {
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index('blocks_blocked_idx').on(t.blockedId),
  ],
);

export const REPORT_KINDS = ['share', 'person', 'coach'] as const;
export const REPORT_REASONS = ['offensive', 'unsafe', 'spam', 'other'] as const;

// Something a user flagged. excerpt is what it said at the time, so it can still be judged after the
// author edits or deletes it.
export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: REPORT_KINDS }).notNull(),
    reason: text('reason', { enum: REPORT_REASONS }).notNull(),
    note: text('note').notNull(),
    excerpt: text('excerpt').notNull(),
    shareId: uuid('share_id').references(() => shares.id, { onDelete: 'set null' }),
    personId: uuid('person_id').references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [
    index('reports_open_idx').on(t.closedAt, t.createdAt),
    index('reports_reporter_idx').on(t.reporterId, t.createdAt),
  ],
);
