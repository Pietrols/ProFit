import type { PlanExercise, Progression } from '../plans/types';

// Works out the next target for a plan exercise from what was actually logged. Nothing is stored
// between sessions, so correcting an old set corrects the suggestion too. It only suggests: the
// plan changes when the user taps.

export type PlanTargets = Pick<PlanExercise, 'targetReps' | 'targetTimeSeconds' | 'targetWeightKg'>;

export type ExposureSet = {
  weight: number | null;
  reps: number | null;
  time: number | null;
  // The targets in effect when the set was logged, after plan difficulty.
  goalReps: number | null;
  goalTime: number | null;
};

// One completed session of the exercise. Only finished sets inside the planned slots are listed.
export type Exposure = {
  sessionId: string;
  easier: boolean;
  plannedSets: number;
  base: PlanTargets; // The plan's own targets that day, before difficulty.
  sets: ExposureSet[];
};

export type Suggestion = {
  kind: 'up' | 'repeat' | 'lighter' | 'ceiling';
  // The plan targets to save if the user accepts. null when there is nothing to change.
  change: Partial<PlanTargets> | null;
  headline: string;
  reason: string;
  sessionId: string;
};

const STALL_SESSIONS = 3;
const LIGHTER = 0.9;
const same = (a: number | null, b: number | null) =>
  a === b || (a !== null && b !== null && Math.abs(a - b) < 1e-6);
const sameTargets = (a: PlanTargets, b: PlanTargets) =>
  same(a.targetReps, b.targetReps) &&
  same(a.targetTimeSeconds, b.targetTimeSeconds) &&
  same(a.targetWeightKg, b.targetWeightKg);
// Keeps 62.50000001 and 0.1 + 0.2 out of saved targets.
const tidy = (value: number) => Math.round(value * 1000) / 1000;

const measure = (rule: Progression['rule']) => (rule === 'time' ? 'time' : 'reps');
const goalOf = (set: ExposureSet, rule: Progression['rule']) =>
  rule === 'time' ? set.goalTime : set.goalReps;

// The load the whole session stands on: the lightest working set, never the best one.
export function workingWeight(exposure: Exposure): number | null {
  const weights = exposure.sets.map((set) => set.weight);
  if (!weights.length || weights.some((weight) => weight === null)) return null;
  return Math.min(...(weights as number[]));
}

export function metTarget(exposure: Exposure, rule: Progression['rule']): boolean {
  if (exposure.sets.length < exposure.plannedSets) return false;
  const planned = exposure.base.targetWeightKg;
  const lifted = workingWeight(exposure);
  if (planned !== null && planned > 0 && (lifted === null || lifted < planned - 1e-6)) return false;
  return exposure.sets.every((set) => {
    const goal = goalOf(set, rule);
    const value = set[measure(rule)];
    return goal !== null && value !== null && value >= goal;
  });
}

const target = (value: PlanTargets, rule: Progression['rule']) =>
  rule === 'time' ? value.targetTimeSeconds : value.targetReps;
const list = (values: (number | null)[]) => values.map((value) => value ?? 'none').join(', ');
const setsWord = (count: number) =>
  count === 1 ? 'Your set' : count === 2 ? 'Both sets' : `All ${count} sets`;

export function suggestNext(
  exercise: PlanTargets & Pick<PlanExercise, 'progression'>,
  history: readonly Exposure[],
  formatKg: (kg: number) => string,
): Suggestion | null {
  const { progression } = exercise;
  if (!progression || target(exercise, progression.rule) === null) return null;
  const { rule } = progression;
  const counted = history.filter((exposure) => !exposure.easier && exposure.sets.length > 0);
  const latest = counted[0];
  // Different targets mean the last suggestion was taken or the user edited the plan. Their call.
  if (!latest || !sameTargets(latest.base, exercise)) return null;

  const weight = workingWeight(latest);
  const goal = goalOf(latest.sets[0]!, rule);
  const unit = rule === 'time' ? 'seconds' : 'reps';
  const at = weight !== null && weight > 0 ? ` at ${formatKg(weight)}` : '';
  const { sessionId } = latest;

  if (metTarget(latest, rule)) {
    const earned = `${setsWord(latest.sets.length)} hit ${goal} ${unit}${at}.`;
    return { ...stepUp(exercise, progression, latest, formatKg), reason: earned, sessionId };
  }

  const missed =
    latest.sets.length < latest.plannedSets
      ? `You finished ${latest.sets.length} of ${latest.plannedSets} sets${at}.`
      : `You got ${list(latest.sets.map((set) => set[measure(rule)]))} of ${goal} ${unit}${at}.`;
  const streak = counted.findIndex(
    (exposure) => metTarget(exposure, rule) || !sameTargets(exposure.base, latest.base),
  );
  const misses = streak < 0 ? counted.length : streak;
  if (misses >= STALL_SESSIONS) {
    const lighter = stepDown(exercise, progression, weight, formatKg);
    if (lighter)
      return {
        ...lighter,
        reason: `${missed} That is ${misses} sessions in a row short of the target.`,
        sessionId,
      };
  }
  return {
    kind: 'repeat',
    change: null,
    headline: 'Same target again',
    reason: missed,
    sessionId,
  };
}

type Step = Pick<Suggestion, 'kind' | 'change' | 'headline'>;

function stepUp(
  exercise: PlanTargets,
  { rule, step, repMin, repMax }: Progression,
  latest: Exposure,
  formatKg: (kg: number) => string,
): Step {
  if (rule === 'time') {
    const time = Math.min(86400, exercise.targetTimeSeconds! + step);
    return { kind: 'up', change: { targetTimeSeconds: time }, headline: `${time} seconds` };
  }
  const weight = workingWeight(latest);
  const heavier = () => {
    const next = tidy(Math.min(2000, (weight ?? 0) + step));
    return { next, text: formatKg(next) };
  };
  if (rule === 'weight') {
    if (weight === null)
      return { kind: 'ceiling', change: null, headline: 'Log the weight to get a suggestion' };
    const { next, text } = heavier();
    return { kind: 'up', change: { targetWeightKg: next }, headline: text };
  }
  const reps = exercise.targetReps!;
  if (reps < repMax!) {
    const next = Math.max(repMin!, reps + 1);
    return { kind: 'up', change: { targetReps: next }, headline: `${next} reps` };
  }
  if (weight !== null && step > 0) {
    const { next, text } = heavier();
    return {
      kind: 'up',
      change: { targetWeightKg: next, targetReps: repMin! },
      headline: `${text} for ${repMin} reps`,
    };
  }
  return {
    kind: 'ceiling',
    change: null,
    headline: 'Top of your range. Add a set or pick a harder variation',
  };
}

function stepDown(
  exercise: PlanTargets,
  { rule, step, repMin }: Progression,
  weight: number | null,
  formatKg: (kg: number) => string,
): Step | null {
  if (rule !== 'time' && weight !== null && weight > 0) {
    // Whole steps keep the lighter load on plates or dumbbells the user already moves in.
    const size = step > 0 ? step : 2.5;
    const next = tidy(Math.max(0, Math.floor((weight * LIGHTER) / size + 1e-9) * size));
    if (next <= 0 || next >= weight) return null;
    return {
      kind: 'lighter',
      change: { targetWeightKg: next },
      headline: `Go lighter: ${formatKg(next)}`,
    };
  }
  const current = target(exercise, rule)!;
  const floor = rule === 'range' ? repMin! : 1;
  const next = Math.max(floor, Math.floor(current * LIGHTER));
  if (next >= current) return null;
  return rule === 'time'
    ? {
        kind: 'lighter',
        change: { targetTimeSeconds: next },
        headline: `Go lighter: ${next} seconds`,
      }
    : { kind: 'lighter', change: { targetReps: next }, headline: `Go lighter: ${next} reps` };
}
