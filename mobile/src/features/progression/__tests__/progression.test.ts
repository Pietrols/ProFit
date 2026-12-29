import { describe, expect, it } from 'vitest';
import type { Progression } from '../../plans/types';
import {
  metTarget,
  suggestNext,
  workingWeight,
  type Exposure,
  type PlanTargets,
} from '../progression';

const kg = (value: number) => `${value} kg`;
const weightRule: Progression = { rule: 'weight', step: 2.5, repMin: null, repMax: null };
const rangeRule: Progression = { rule: 'range', step: 2.5, repMin: 8, repMax: 10 };
const timeRule: Progression = { rule: 'time', step: 5, repMin: null, repMax: null };
const plan = (targets: Partial<PlanTargets>, progression: Progression | null = weightRule) => ({
  targetReps: 8,
  targetTimeSeconds: null,
  targetWeightKg: null,
  ...targets,
  progression,
});

function session(
  reps: (number | null)[],
  weight: number | null,
  base: Partial<PlanTargets> = {},
  extra: Partial<Exposure> = {},
): Exposure {
  const targets = { targetReps: 8, targetTimeSeconds: null, targetWeightKg: null, ...base };
  return {
    sessionId: 'latest',
    easier: false,
    plannedSets: 3,
    base: targets,
    sets: reps.map((value) => ({
      weight,
      reps: value,
      time: null,
      goalReps: targets.targetReps,
      goalTime: null,
    })),
    ...extra,
  };
}

describe('adding weight', () => {
  it('suggests the next step after every set hits its reps, and says why', () => {
    expect(suggestNext(plan({}), [session([8, 8, 9], 60)], kg)).toEqual({
      kind: 'up',
      change: { targetWeightKg: 62.5 },
      headline: '62.5 kg',
      reason: 'All 3 sets hit 8 reps at 60 kg.',
      sessionId: 'latest',
    });
  });

  it('never adds load after a missed rep, a missing set or a lighter set', () => {
    const short = suggestNext(plan({}), [session([8, 8, 6], 60)], kg);
    expect(short).toMatchObject({ kind: 'repeat', change: null });
    expect(short?.reason).toBe('You got 8, 8, 6 of 8 reps at 60 kg.');
    const unfinished = suggestNext(plan({}), [session([8, 8], 60)], kg);
    expect(unfinished).toMatchObject({ kind: 'repeat', change: null });
    expect(unfinished?.reason).toBe('You finished 2 of 3 sets at 60 kg.');
    const planned = { targetWeightKg: 60 };
    expect(suggestNext(plan(planned), [session([8, 8, 8], 55, planned)], kg)).toMatchObject({
      kind: 'repeat',
    });
  });

  it('builds on the lightest set of the session, not the best one', () => {
    const mixed = session([8, 8, 8], 60);
    mixed.sets[1]!.weight = 55;
    expect(workingWeight(mixed)).toBe(55);
    expect(suggestNext(plan({}), [mixed], kg)?.change).toEqual({ targetWeightKg: 57.5 });
  });

  it('asks for a weight instead of inventing one', () => {
    expect(suggestNext(plan({}), [session([8, 8, 8], null)], kg)).toMatchObject({
      kind: 'ceiling',
      change: null,
    });
  });

  it('suggests about ten percent less after three misses in a row at the same target', () => {
    const base = { targetWeightKg: 60 };
    const miss = () => session([8, 7, 6], 60, base);
    expect(suggestNext(plan(base), [miss(), miss()], kg)?.kind).toBe('repeat');
    const stalled = suggestNext(plan(base), [miss(), miss(), miss()], kg);
    expect(stalled).toMatchObject({ kind: 'lighter', change: { targetWeightKg: 52.5 } });
    expect(stalled?.reason).toContain('3 sessions in a row');
    const recovered = [miss(), miss(), session([8, 8, 8], 60, base), miss()];
    expect(suggestNext(plan(base), recovered, kg)?.kind).toBe('repeat');
    const olderTarget = [miss(), miss(), session([5, 5, 5], 70, { targetWeightKg: 70 })];
    expect(suggestNext(plan(base), olderTarget, kg)?.kind).toBe('repeat');
  });
});

describe('when there is nothing to say', () => {
  it('stays quiet without a rule, a target or a session', () => {
    expect(suggestNext(plan({}, null), [session([8, 8, 8], 60)], kg)).toBeNull();
    expect(suggestNext(plan({ targetReps: null }), [session([8], 60)], kg)).toBeNull();
    expect(suggestNext(plan({}), [], kg)).toBeNull();
    expect(suggestNext(plan({}), [session([], 60)], kg)).toBeNull();
  });

  it('stays quiet once the suggestion is taken or the plan was edited by hand', () => {
    expect(suggestNext(plan({ targetWeightKg: 62.5 }), [session([8, 8, 8], 60)], kg)).toBeNull();
    expect(suggestNext(plan({ targetReps: 5 }), [session([8, 8, 8], 60)], kg)).toBeNull();
  });

  it('looks past an easier day in both directions', () => {
    const easy = session([8, 8, 8], 40, {}, { easier: true, sessionId: 'easy' });
    const real = session([8, 8, 8], 60, {}, { sessionId: 'real' });
    expect(suggestNext(plan({}), [easy, real], kg)).toMatchObject({
      sessionId: 'real',
      change: { targetWeightKg: 62.5 },
    });
    expect(suggestNext(plan({}), [easy], kg)).toBeNull();
  });
});

describe('rep ranges', () => {
  it('climbs one rep at a time, then adds weight and starts the range again', () => {
    const at = (targetReps: number, reps: number) =>
      suggestNext(
        plan({ targetReps }, rangeRule),
        [session([reps, reps, reps], 20, { targetReps })],
        kg,
      );
    expect(at(8, 8)?.change).toEqual({ targetReps: 9 });
    expect(at(10, 10)).toMatchObject({
      change: { targetWeightKg: 22.5, targetReps: 8 },
      headline: '22.5 kg for 8 reps',
    });
  });

  it('says when bodyweight work has reached the top of its range', () => {
    const rule = { ...rangeRule, step: 0 };
    const top = session([10, 10, 10], null, { targetReps: 10 });
    expect(suggestNext(plan({ targetReps: 10 }, rule), [top], kg)).toMatchObject({
      kind: 'ceiling',
      change: null,
    });
  });

  it('measures against the target after plan difficulty', () => {
    const hard = session([8, 8, 8], 20);
    for (const set of hard.sets) set.goalReps = 10;
    expect(metTarget(hard, 'range')).toBe(false);
  });
});

describe('time', () => {
  it('adds seconds after a hit and shortens the hold after a stall', () => {
    const hold = (seconds: number, target = 30): Exposure => ({
      ...session([null, null, null], null, { targetReps: null, targetTimeSeconds: target }),
      sets: [0, 1, 2].map(() => ({
        weight: null,
        reps: null,
        time: seconds,
        goalReps: null,
        goalTime: target,
      })),
    });
    const base = plan({ targetReps: null, targetTimeSeconds: 30 }, timeRule);
    expect(suggestNext(base, [hold(31)], kg)).toMatchObject({
      change: { targetTimeSeconds: 35 },
      reason: 'All 3 sets hit 30 seconds.',
    });
    expect(suggestNext(base, [hold(20), hold(22), hold(25)], kg)).toMatchObject({
      kind: 'lighter',
      change: { targetTimeSeconds: 27 },
    });
  });
});
