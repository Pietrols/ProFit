import { describe, expect, it } from 'vitest';
import { addDays } from '../../../lib/dates';
import {
  allowedGap,
  habitStreak,
  isoWeekday,
  trainingStreak,
  type Schedule,
  type TrainingDay,
} from '../streaks';

// 9 October 2026 is a Friday.
const friday = '2026-10-09';
const did = (...dates: string[]): TrainingDay[] => dates.map((date) => ({ date, rest: false }));
const monWedFri: Schedule = {
  shape: 'weekly',
  changedOn: '2026-01-01',
  days: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    restDay: ![1, 3, 5].includes(weekday),
  })),
};
const cycle: Schedule = { shape: 'cycle', changedOn: '2026-01-01', days: [] };

describe('a weekly plan', () => {
  const twoWeeks = did('2026-09-28', '2026-09-30', '2026-10-02', '2026-10-05', '2026-10-07');

  it('counts planned sessions across rest days and weekends', () => {
    expect(isoWeekday(friday)).toBe(5);
    expect(trainingStreak(monWedFri, twoWeeks, friday, null)).toEqual({
      count: 5,
      lastSafeDay: friday,
    });
    expect(trainingStreak(monWedFri, [...twoWeeks, ...did(friday)], friday, null)).toEqual({
      count: 6,
      lastSafeDay: '2026-10-12',
    });
  });

  it('does not break before today is over, but breaks the day after a missed session', () => {
    expect(trainingStreak(monWedFri, twoWeeks, friday, null).count).toBe(5);
    expect(trainingStreak(monWedFri, twoWeeks, '2026-10-10', null).count).toBe(0);
  });

  it('starts again after a missed planned day', () => {
    const missedMonday = did('2026-09-30', '2026-10-02', '2026-10-07', friday);
    expect(trainingStreak(monWedFri, missedMonday, friday, null).count).toBe(2);
  });

  it('counts an extra workout on a rest day', () => {
    expect(trainingStreak(monWedFri, [...twoWeeks, ...did('2026-10-06')], friday, null).count).toBe(
      6,
    );
  });

  it('does not judge earlier weeks by a schedule that did not exist yet', () => {
    const changed = { ...monWedFri, changedOn: '2026-10-07' };
    const tueThu = did('2026-09-29', '2026-10-01', '2026-10-03', '2026-10-06', '2026-10-07');
    expect(trainingStreak(changed, tueThu, friday, 3).count).toBe(5);
    expect(trainingStreak(monWedFri, tueThu, friday, 3).count).toBe(2);
  });
});

describe('a cycle or no plan', () => {
  it('keeps the chain while the gap fits the training week', () => {
    expect([null, 1, 2, 3, 5, 7].map(allowedGap)).toEqual([4, 8, 5, 4, 3, 3]);
    const days = did('2026-10-01', '2026-10-05', '2026-10-08');
    expect(trainingStreak(cycle, days, friday, 3)).toEqual({
      count: 3,
      lastSafeDay: '2026-10-12',
    });
    expect(trainingStreak(null, days, friday, 5).count).toBe(2);
  });

  it('ends after the last safe day, not on it', () => {
    const days = did('2026-10-01', '2026-10-05');
    expect(trainingStreak(cycle, days, friday, 3).count).toBe(2);
    expect(trainingStreak(cycle, days, '2026-10-10', 3)).toEqual({ count: 0, lastSafeDay: null });
  });

  it('lets a recorded rest day hold the chain without adding to it', () => {
    const rest = { date: '2026-10-07', rest: true };
    const days = [...did('2026-10-03', '2026-10-04'), rest];
    expect(trainingStreak(cycle, days, friday, 5).count).toBe(2);
    expect(trainingStreak(cycle, [rest], friday, 5).count).toBe(0);
  });

  it('counts two workouts on one day once and ignores dates after today', () => {
    expect(trainingStreak(cycle, did(friday, friday, '2026-12-01'), friday, 3).count).toBe(1);
  });
});

describe('the daily habit', () => {
  it('counts finished days up to today or yesterday', () => {
    const days = new Set(['2026-10-05', '2026-10-07', '2026-10-08']);
    expect(habitStreak(days, friday)).toEqual({ count: 2, lastSafeDay: friday });
    expect(habitStreak(new Set([...days, friday]), friday)).toEqual({
      count: 3,
      lastSafeDay: '2026-10-10',
    });
    expect(habitStreak(days, '2026-10-10').count).toBe(0);
  });

  it('crosses month, year and clock changes one calendar day at a time', () => {
    const days = new Set(Array.from({ length: 40 }, (_, n) => addDays('2027-01-10', -n)));
    expect(habitStreak(days, '2027-01-10').count).toBe(40);
  });
});
