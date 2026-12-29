import { scaleTargets, type Completion } from '../plans/logic';
import type { Difficulty, Plan, PlanDay, PlanExercise, Targets } from '../plans/types';
import { setLogId } from './identity';
import { latestRecords } from './recordOrder';
import { isComplete, logsSides, sameSides, totalReps } from './sides';
import { validateStableSetRecord } from './structureModel';
import type { WorkoutResult } from './structureTypes';
import {
  sessionInput,
  setInput,
  validateSession,
  validateSet,
  validateSnapshot,
  validTime,
} from './model';
import type { SetLog, SetValues, SnapshotExercise, WorkoutSession, WorkoutSnapshot } from './types';

type Stored<T> = T & { deletedAt?: string | null };
export type WorkoutHistory = { session: Stored<WorkoutSession>; logs: readonly Stored<SetLog>[] };
export type ExerciseSet = { exerciseId: string; log: WorkoutResult };
export type PersonalRecord = {
  metric: 'heaviestWeight' | 'repsAtWeight' | 'estimatedOneRepMax' | 'longestTime';
  value: number;
  previousBest: number | null;
  weightKg?: number;
};
const chronological = (a: Pick<SetLog, 'id' | 'loggedAt'>, b: Pick<SetLog, 'id' | 'loggedAt'>) =>
  Date.parse(a.loggedAt) - Date.parse(b.loggedAt) || a.id.localeCompare(b.id);
const liveSession = (s: Stored<WorkoutSession>) =>
  !s.deletedAt && validateSession(sessionInput(s)) === null;
const validLog = (s: WorkoutResult) =>
  !s.deletedAt &&
  ('itemId' in s
    ? validateStableSetRecord(s) === null
    : !('side' in s) && !('targetsAtPerformance' in s) && validateSet(setInput(s)) === null) &&
  isComplete(s);

export function sessionSnapshot(
  plan: Plan,
  day: PlanDay,
  exercises: readonly PlanExercise[],
  names: ReadonlyMap<string, string>,
): WorkoutSnapshot {
  if (day.planId !== plan.id) throw new Error('Choose a day from this plan.');
  const ordered = exercises
    .filter((e) => e.dayId === day.id)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const snapshot: WorkoutSnapshot = {
    planName: plan.name,
    dayName: day.name,
    difficulty: plan.difficulty,
    restDay: day.restDay,
    exercises: day.restDay
      ? []
      : ordered.map((e) => {
          const name = names.get(e.exerciseId);
          if (!name) throw new Error('An exercise is unavailable. Edit the plan before starting.');
          return {
            exerciseId: e.exerciseId,
            name,
            sets: e.sets,
            restSeconds: e.restSeconds,
            targetReps: e.targetReps,
            targetTimeSeconds: e.targetTimeSeconds,
            targetDistanceMetres: e.targetDistanceMetres,
            logFields: [...e.logFields],
            targetWeightKg: e.targetWeightKg,
          };
        }),
  };
  const error = validateSnapshot(snapshot);
  if (error) throw new Error(error);
  return snapshot;
}
export function sessionTargets(
  exercise: SnapshotExercise,
  difficulty: Difficulty,
  easierToday: boolean,
): Targets {
  return scaleTargets(exercise, easierToday ? 'gentle' : difficulty);
}

// Inputs come from the signed-in user's storage reads. Pick the latest edit before filtering
// deletions, so an old copy cannot resurrect a removed or explicitly incomplete set.
export function completedSets(
  session: Stored<WorkoutSession>,
  logs: readonly Stored<SetLog>[],
): SetLog[] {
  if (!liveSession(session)) return [];
  return latestRecords(logs.filter((log) => log.sessionId === session.id))
    .filter(
      (log) =>
        validLog(log) &&
        !validateSet(setInput(log), session.snapshot) &&
        log.id === setLogId(session.id, log.exercisePosition, log.setIndex) &&
        Date.parse(log.loggedAt) >= Date.parse(session.startedAt) &&
        (session.endedAt === null || Date.parse(log.loggedAt) <= Date.parse(session.endedAt)),
    )
    .sort((a, b) => a.exercisePosition - b.exercisePosition || a.setIndex - b.setIndex);
}
export function workoutProgress(
  session: Stored<WorkoutSession>,
  logs: readonly Stored<SetLog>[],
): {
  total: number;
  completed: number;
  next: { exercisePosition: number; setIndex: number } | null;
} {
  const done = completedSets(session, logs);
  const slots = new Set(done.map((s) => `${s.exercisePosition}:${s.setIndex}`));
  let total = 0;
  let next: { exercisePosition: number; setIndex: number } | null = null;
  if (liveSession(session))
    session.snapshot.exercises.forEach((exercise, exercisePosition) => {
      total += exercise.sets;
      for (let setIndex = 0; setIndex < exercise.sets; setIndex += 1) {
        if (!next && !slots.has(`${exercisePosition}:${setIndex}`))
          next = { exercisePosition, setIndex };
      }
    });
  return { total, completed: done.length, next };
}

function historySets(history: readonly WorkoutHistory[], before: string): ExerciseSet[] {
  if (!validTime(before)) return [];
  return history.flatMap(({ session, logs }) => {
    if (
      !liveSession(session) ||
      session.status !== 'completed' ||
      Date.parse(session.endedAt!) > Date.parse(before)
    )
      return [];
    return completedSets(session, logs).map((log) => ({
      exerciseId: session.snapshot.exercises[log.exercisePosition]!.exerciseId,
      log,
    }));
  });
}
export function prefill(
  exercise: SnapshotExercise,
  targets: Targets,
  history: readonly WorkoutHistory[],
  before: string,
): SetValues {
  return prefillFromSets(exercise, targets, historySets(history, before));
}
// These rows have already been scoped to the owner and eligible completion cutoff.
export function prefillFromSets(
  exercise: SnapshotExercise,
  targets: Targets,
  history: readonly ExerciseSet[],
): SetValues {
  const previous = history
    .filter(
      (s) =>
        s.exerciseId === exercise.exerciseId &&
        validLog(s.log) &&
        sameSides(s.log, { ...exercise, values: {} }),
    )
    .sort((a, b) => chronological(b.log, a.log));
  const result: SetValues = {};
  const preferred = {
    reps: targets.targetReps,
    time: targets.targetTimeSeconds,
    distance: targets.targetDistanceMetres,
    rest: exercise.restSeconds,
    weight: exercise.targetWeightKg ?? null,
  };
  for (const field of ['reps', 'weight', 'time', 'distance', 'rest'] as const) {
    if (!exercise.logFields.includes(field)) continue;
    const value =
      preferred[field] ??
      previous.find((s) => s.log.values[field] !== undefined)?.log.values[field];
    if (value !== undefined && value !== null) result[field] = value;
  }
  if (logsSides(exercise.logFields) && result.reps !== undefined) {
    result.repsLeft = result.reps;
    result.repsRight = result.reps;
  }
  return result;
}
export function estimatedOneRepMax(weightKg: number, reps: number): number | null {
  if (
    !Number.isFinite(weightKg) ||
    weightKg <= 0 ||
    weightKg > 2000 ||
    !Number.isInteger(reps) ||
    reps < 1 ||
    reps > 10
  )
    return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}
export function personalRecords(
  candidate: ExerciseSet,
  previousLogs: readonly ExerciseSet[],
): PersonalRecord[] {
  if (!validLog(candidate.log)) return [];
  const previous = previousLogs.filter(
    (s) =>
      s.exerciseId === candidate.exerciseId &&
      sameSides(s.log, candidate.log) &&
      validLog(s.log) &&
      chronological(s.log, candidate.log) < 0,
  );
  const v = candidate.log.values;
  const records: PersonalRecord[] = [];
  function compare(
    metric: PersonalRecord['metric'],
    value: number | null | undefined,
    metricValue: (values: SetValues) => number | null | undefined,
    weightKg?: number,
  ) {
    if (value === null || value === undefined || value <= 0) return;
    const values = previous
      .map((s) => metricValue(s.log.values))
      .filter((n): n is number => n !== null && n !== undefined && n > 0);
    const previousBest = values.length
      ? values.reduce((best, value) => Math.max(best, value), 0)
      : null;
    if (previousBest === null || value > previousBest)
      records.push({
        metric,
        value,
        previousBest,
        ...(weightKg === undefined ? {} : { weightKg }),
      });
  }
  const load = (values: SetValues) => (values.reps === 0 ? null : values.weight);
  compare('heaviestWeight', load(v), load);
  if (v.weight !== undefined)
    compare('repsAtWeight', v.reps, (p) => (p.weight === v.weight ? p.reps : null), v.weight);
  compare('estimatedOneRepMax', estimatedOneRepMax(v.weight ?? 0, v.reps ?? 0), (p) =>
    estimatedOneRepMax(p.weight ?? 0, p.reps ?? 0),
  );
  compare('longestTime', v.time, (p) => p.time);
  return records;
}
export function sessionVolume(
  session: Stored<WorkoutSession>,
  logs: readonly Stored<SetLog>[],
): number {
  return performedVolume(completedSets(session, logs));
}

export function performedVolume(logs: readonly WorkoutResult[]): number {
  return logs
    .filter(validLog)
    .reduce((total, log) => total + (log.values.weight ?? 0) * totalReps(log), 0);
}
export function sessionResults(
  session: Stored<WorkoutSession>,
  logs: readonly Stored<SetLog>[],
  history: readonly WorkoutHistory[],
) {
  return sessionResultsFromSets(
    session,
    logs,
    historySets(
      history.filter((h) => h.session.id !== session.id),
      session.startedAt,
    ),
  );
}
export function sessionResultsFromSets(
  session: Stored<WorkoutSession>,
  logs: readonly Stored<SetLog>[],
  history: readonly ExerciseSet[],
) {
  const completed = completedSets(session, logs).map((log) => ({
    exerciseId: session.snapshot.exercises[log.exercisePosition]!.exerciseId,
    log,
  }));
  return { ...workoutProgress(session, logs), ...performedResults(session, completed, history) };
}

// Callers resolve owned parent/slot eligibility before sharing these metric calculations.
export function performedResults(
  session: Pick<WorkoutSession, 'id' | 'status'>,
  completed: readonly ExerciseSet[],
  history: readonly ExerciseSet[],
) {
  const earlier = history.filter((row) => row.log.sessionId !== session.id);
  const records: { setId: string; exerciseId: string; record: PersonalRecord }[] = [];
  if (session.status !== 'abandoned')
    for (const candidate of completed
      .filter((row) => validLog(row.log))
      .sort((a, b) => chronological(a.log, b.log))) {
      records.push(
        ...personalRecords(candidate, earlier).map((record) => ({
          setId: candidate.log.id,
          exerciseId: candidate.exerciseId,
          record,
        })),
      );
      earlier.push(candidate);
    }
  return {
    volumeKg: performedVolume(completed.map((row) => row.log)),
    records,
  };
}
export function sessionSummary(
  session: Stored<WorkoutSession>,
  logs: readonly Stored<SetLog>[],
  history: readonly WorkoutHistory[],
  now: string,
) {
  const end = session.endedAt ?? now;
  const elapsedSeconds =
    liveSession(session) && validTime(end)
      ? Math.max(0, (Date.parse(end) - Date.parse(session.startedAt)) / 1000)
      : 0;
  return { ...sessionResults(session, logs, history), elapsedSeconds };
}
export function lastCompletion(
  planId: string,
  sessions: readonly Stored<WorkoutSession>[],
): Completion | null {
  const last = sessions
    .filter((s) => liveSession(s) && s.planId === planId && s.status === 'completed')
    .sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!) || a.id.localeCompare(b.id))[0];
  return last ? { planId, dayId: last.dayId, date: last.localDate } : null;
}
