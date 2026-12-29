import type { LogField } from '../plans/types';
import type { SetValues } from './types';

// One-arm and one-leg work. An exercise that logs 'sides' records left and right reps, and its
// weight is the load on one side. `reps` is then the lower of the two, so targets, records and
// progression only ever count what both sides managed. One recorded side is saved but incomplete.

type LoggedValues = { logFields: readonly LogField[]; values: SetValues };

export const logsSides = (fields: readonly LogField[]) => fields.includes('sides');

export function withSides(values: SetValues): SetValues {
  const rest = { ...values };
  delete rest.reps;
  const { repsLeft, repsRight } = values;
  if (repsLeft === undefined || repsRight === undefined) return rest;
  return { ...rest, reps: Math.min(repsLeft, repsRight) };
}

export function validSides(fields: readonly LogField[], values: SetValues): boolean {
  if (!logsSides(fields)) return values.repsLeft === undefined && values.repsRight === undefined;
  return fields.includes('reps') && withSides(values).reps === values.reps;
}

export function isComplete({ logFields, values }: LoggedValues): boolean {
  if (values.done === false) return false;
  return !logsSides(logFields) || (values.repsLeft !== undefined && values.repsRight !== undefined);
}

// Every rep performed, so 10 left and 9 right at 20 kg is 19 reps of work.
export function totalReps({ logFields, values }: LoggedValues): number {
  return logsSides(logFields)
    ? (values.repsLeft ?? 0) + (values.repsRight ?? 0)
    : (values.reps ?? 0);
}

export const sameSides = (a: LoggedValues, b: LoggedValues) =>
  logsSides(a.logFields) === logsSides(b.logFields);
