import { describe, expect, it } from 'vitest';
import { bars, buckets, change, line, rangeDates, scale } from '../series';

const today = '2026-10-09'; // Friday

describe('time slots', () => {
  it('ends every range today and covers it without gaps or overlaps', () => {
    const counts = { week: 7, month: 30, quarter: 13, year: 12 } as const;
    for (const range of ['week', 'month', 'quarter', 'year'] as const) {
      const slots = buckets(range, today);
      expect(slots).toHaveLength(counts[range]);
      expect(slots.at(-1)!.from <= today && slots.at(-1)!.to >= today).toBe(true);
      for (let i = 1; i < slots.length; i += 1) {
        const gap = Date.parse(slots[i]!.from) - Date.parse(slots[i - 1]!.to);
        expect(gap).toBe(86_400_000);
      }
    }
    expect(buckets('week', today).map((slot) => slot.label)).toEqual([
      'Sat',
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
    ]);
    expect(buckets('year', today)[0]).toEqual({
      from: '2025-11-01',
      to: '2025-11-30',
      label: 'Nov',
    });
    expect(rangeDates('quarter', today)).toEqual({ from: '2026-07-11', to: today });
  });
});

describe('bars', () => {
  const values = [
    { date: '2026-10-07', value: 100 },
    { date: '2026-10-07', value: 50 },
    { date: '2026-10-09', value: 30 },
    { date: '2026-01-01', value: 999 },
  ];
  it('adds or averages inside a slot and leaves empty slots empty', () => {
    const week = buckets('week', today);
    expect(bars(week, values, 'sum').map((bar) => bar.value)).toEqual([
      null,
      null,
      null,
      null,
      150,
      null,
      30,
    ]);
    expect(bars(week, values, 'mean')[4]!.value).toBe(75);
    expect(bars(week, [{ date: today, value: 0 }], 'sum').at(-1)!.value).toBe(0);
  });
});

describe('lines', () => {
  it('places points by date, in order, and drops what is outside', () => {
    const points = line(
      [
        { date: '2026-10-09', value: 80 },
        { date: '2026-10-03', value: 82 },
        { date: '2026-10-06', value: 81 },
        { date: '2026-09-01', value: 90 },
      ],
      '2026-10-03',
      '2026-10-09',
    );
    expect(points.map((p) => [p.x, p.value])).toEqual([
      [0, 82],
      [0.5, 81],
      [1, 80],
    ]);
    expect(change(points)).toBe(-2);
    expect(change(points.slice(0, 1))).toBeNull();
  });
});

describe('axis', () => {
  it('uses round ends that contain every value', () => {
    expect(scale([1840], true)).toEqual({ min: 0, max: 2000 });
    expect(scale([80.4, 82.1], false)).toEqual({ min: 80, max: 82.5 });
    expect(scale([3], true)).toEqual({ min: 0, max: 3 });
    for (const values of [[0.3, 0.7], [59, 61, 64], [12345, 99], [5], [0], [70, 70]])
      for (const fromZero of [true, false]) {
        const { min, max } = scale(values, fromZero);
        expect(min).toBeLessThanOrEqual(Math.min(...values));
        expect(max).toBeGreaterThanOrEqual(Math.max(...values));
        expect(max).toBeGreaterThan(min);
      }
  });
});
