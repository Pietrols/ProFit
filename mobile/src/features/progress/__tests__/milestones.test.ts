import { expect, it } from 'vitest';
import { markSeen, milestones, milestoneTitle, nextCelebration } from '../milestones';

const state = { workouts: 10, streak: 3, habit: 0 };

it('lists every badge reached', () => {
  expect(milestones(state).map((m) => m.key)).toEqual(['workouts/1', 'workouts/10', 'streak/3']);
  expect(milestoneTitle({ key: '', kind: 'workouts', count: 1 })).toBe('First workout');
});

it('celebrates each one once, the streak first', () => {
  const first = nextCelebration(state, ['workouts/1']);
  expect(first?.key).toBe('streak/3');
  const seen = markSeen(state, ['workouts/1']);
  expect(nextCelebration(state, seen)).toBeNull();
  expect(nextCelebration({ ...state, workouts: 25 }, seen)?.key).toBe('workouts/25');
});

it('does not celebrate a streak badge again after the streak restarts', () => {
  const seen = markSeen(state, []);
  expect(nextCelebration({ ...state, streak: 0 }, seen)).toBeNull();
  expect(nextCelebration({ ...state, streak: 3 }, seen)).toBeNull();
});

it('stays quiet about the past on a new phone, but not about today', () => {
  expect(nextCelebration({ workouts: 412, streak: 19, habit: 5 }, null)).toBeNull();
  expect(nextCelebration({ workouts: 1, streak: 1, habit: 0 }, null)?.key).toBe('workouts/1');
});
