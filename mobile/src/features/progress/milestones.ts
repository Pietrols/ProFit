// Badges for turning up. Personal records are celebrated in the workout where they happen.

export type MilestoneKind = 'workouts' | 'streak' | 'habit';
export type Milestone = { key: string; kind: MilestoneKind; count: number };
export type MilestoneState = { workouts: number; streak: number; habit: number };

const STEPS: Record<MilestoneKind, number[]> = {
  workouts: [1, 10, 25, 50, 100, 200, 365, 500, 1000],
  streak: [3, 7, 14, 30, 50, 100, 200, 365],
  habit: [7, 30, 60, 100, 200, 365],
};
const KINDS: MilestoneKind[] = ['workouts', 'streak', 'habit'];

export function milestones(state: MilestoneState): Milestone[] {
  return KINDS.flatMap((kind) =>
    STEPS[kind]
      .filter((count) => state[kind] >= count)
      .map((count) => ({ key: `${kind}/${count}`, kind, count })),
  );
}

export function milestoneTitle({ kind, count }: Milestone): string {
  if (kind === 'workouts') return count === 1 ? 'First workout' : `${count} workouts`;
  return kind === 'streak' ? `${count} workouts in a row` : `${count} habit days in a row`;
}

export function milestoneMessage({ kind, count }: Milestone): string {
  if (kind === 'workouts')
    return count === 1 ? 'You started. That is the hard part.' : 'Every one of them counted.';
  return kind === 'streak' ? 'You keep turning up.' : 'Small things, every day.';
}

// seen is null the first time on a phone. Then only a milestone reached exactly now is news, so a
// new phone does not replay two years of badges.
export function nextCelebration(
  state: MilestoneState,
  seen: readonly string[] | null,
): Milestone | null {
  const fresh = milestones(state).filter((milestone) =>
    seen ? !seen.includes(milestone.key) : state[milestone.kind] === milestone.count,
  );
  const last = (kind: MilestoneKind) => fresh.filter((m) => m.kind === kind).at(-1);
  return last('streak') ?? last('workouts') ?? last('habit') ?? null;
}

// Once shown, every milestone reached so far is old news, including smaller ones passed together.
export const markSeen = (state: MilestoneState, seen: readonly string[] | null): string[] => [
  ...new Set([...(seen ?? []), ...milestones(state).map(({ key }) => key)]),
];
