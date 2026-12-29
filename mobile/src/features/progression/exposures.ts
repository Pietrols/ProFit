import type { Database } from '../../lib/db/database';
import { timeSqlV1 } from '../../lib/db/timeSql';
import { listPlanExercises, savePlanExercise } from '../plans/plans';
import type { PlanExercise } from '../plans/types';
import { readSession, SESSION_COLUMNS, type SessionRow } from '../workouts/sessionReads';
import { readSessionStructure } from '../workouts/structureReads';
import { isComplete } from '../workouts/sides';
import type { SnapshotExercise, WorkoutSession } from '../workouts/types';
import type { Exposure, PlanTargets, Suggestion } from './progression';

// Enough to see a stall behind a few easier days, few enough to stay instant with years of logs.
const SESSIONS_READ = 8;

const targetsOf = (exercise: SnapshotExercise): PlanTargets => ({
  targetReps: exercise.targetReps,
  targetTimeSeconds: exercise.targetTimeSeconds,
  targetWeightKg: exercise.targetWeightKg ?? null,
});

type Structure = Awaited<ReturnType<typeof readSessionStructure>>;

// The nth time an exercise appears in a day matches its nth appearance in the old session, so a
// day that uses one exercise twice keeps the two apart.
function exposureOf(
  session: WorkoutSession,
  { itemView, resultView }: Structure,
  exerciseId: string,
  occurrence: number,
): Exposure | null {
  const positions = session.snapshot.exercises.flatMap((exercise, position) =>
    exercise.exerciseId === exerciseId ? [position] : [],
  );
  const position = positions[occurrence];
  if (position === undefined || !resultView.available) return null;
  const original = session.snapshot.exercises[position]!;
  const item = itemView.items.find(
    (row) => row.origin === 'planned' && row.originalPosition === position,
  );
  if (!item) return null;
  const sets = resultView.loggedResults
    .filter((row) => row.itemId === item.id && isComplete(row.log))
    .filter((row) => row.log.setIndex < original.sets)
    .map(({ log, targetsAtPerformance }) => ({
      weight: log.values.weight ?? null,
      reps: log.values.reps ?? null,
      time: log.values.time ?? null,
      goalReps: targetsAtPerformance?.targetReps ?? original.targetReps,
      goalTime: targetsAtPerformance?.targetTimeSeconds ?? original.targetTimeSeconds,
    }));
  return {
    sessionId: session.id,
    easier: session.easierToday,
    plannedSets: original.sets,
    base: targetsOf(original),
    sets,
  };
}

export type DayProgress = { exercise: PlanExercise; history: Exposure[] }[];

export function readDayProgress(db: Database, userId: string, dayId: string): Promise<DayProgress> {
  return db.transaction(async (tx) => {
    const exercises = await listPlanExercises(tx, userId, dayId);
    if (!exercises.some((exercise) => exercise.progression)) return [];
    const rows = await tx.all<SessionRow>(
      `SELECT ${SESSION_COLUMNS} FROM workout_sessions
       WHERE user_id = ? AND day_id = ? AND status = 'completed' AND deleted_at IS NULL
       ORDER BY ${timeSqlV1('ended_at')} DESC, id LIMIT ?`,
      [userId, dayId, SESSIONS_READ],
    );
    const sessions = rows.map(readSession).filter((session) => !session.snapshot.restDay);
    const loaded: { session: WorkoutSession; structure: Structure }[] = [];
    for (const session of sessions)
      loaded.push({ session, structure: await readSessionStructure(tx, userId, session) });
    const seen = new Map<string, number>();
    return exercises.map((exercise) => {
      const occurrence = seen.get(exercise.exerciseId) ?? 0;
      seen.set(exercise.exerciseId, occurrence + 1);
      return {
        exercise,
        history: loaded.flatMap(({ session, structure }) => {
          const exposure = exposureOf(session, structure, exercise.exerciseId, occurrence);
          return exposure ? [exposure] : [];
        }),
      };
    });
  });
}

// Saves an accepted suggestion. The plan is read again first, so a suggestion made before an edit
// on another screen or phone cannot overwrite that edit.
export async function acceptSuggestion(
  db: Database,
  userId: string,
  exercise: PlanExercise,
  suggestion: Suggestion,
  now: Date,
): Promise<void> {
  if (!suggestion.change) throw new Error('There is nothing to change for this exercise.');
  const current = (await listPlanExercises(db, userId, exercise.dayId)).find(
    (row) => row.id === exercise.id,
  );
  if (!current) throw new Error('This exercise is no longer in your plan.');
  if (
    current.targetReps !== exercise.targetReps ||
    current.targetTimeSeconds !== exercise.targetTimeSeconds ||
    current.targetWeightKg !== exercise.targetWeightKg
  )
    throw new Error('Your plan changed since this suggestion. Check the new target.');
  await savePlanExercise(db, userId, { ...current, ...suggestion.change }, now, current.id);
}
