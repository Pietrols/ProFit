import { describe, expect, it } from 'vitest';
import {
  convertPlateWeight,
  DEFAULT_SETUP,
  describePlates,
  loadPlates,
  validatePlateSetup,
  type PlateSetup,
} from '../plates';

const kg = DEFAULT_SETUP.kg;
const only = (plates: PlateSetup['plates'], bar = 20): PlateSetup => ({ ...kg, bar, plates });

describe('plate loading', () => {
  it('loads common totals exactly with the fewest plates', () => {
    expect(loadPlates(100, kg)).toMatchObject({
      total: 100,
      shortfall: 0,
      perSide: [
        { size: 25, pairs: 1 },
        { size: 15, pairs: 1 },
      ],
    });
    expect(describePlates(loadPlates(62.5, kg), 'kg')).toBe('20 + 1.25 kg on each side');
    expect(describePlates(loadPlates(140, kg), 'kg')).toBe('2 x 25 + 10 kg on each side');
  });

  it('finds a combination that taking the biggest plate first would miss', () => {
    const plates = [
      { size: 25, pairs: 1 },
      { size: 15, pairs: 2 },
    ];
    expect(loadPlates(80, only(plates))).toMatchObject({
      total: 80,
      perSide: [{ size: 15, pairs: 2 }],
    });
  });

  it('shows the closest lighter load and never a heavier one', () => {
    expect(loadPlates(61, kg)).toMatchObject({ total: 60, shortfall: 1 });
    expect(loadPlates(200, only([{ size: 10, pairs: 2 }]))).toMatchObject({
      total: 60,
      shortfall: 140,
    });
    expect(loadPlates(60, only([{ size: 25, pairs: 0 }]))).toMatchObject({
      total: 20,
      shortfall: 40,
    });
  });

  it('counts the bar and collars, whatever they weigh', () => {
    const light: PlateSetup = { ...kg, bar: 15, collars: 5 };
    expect(loadPlates(40, light)).toMatchObject({ total: 40, perSide: [{ size: 10, pairs: 1 }] });
    expect(loadPlates(20, light)).toMatchObject({ total: 20, perSide: [], belowBar: false });
    expect(loadPlates(10, light)).toMatchObject({ total: 20, belowBar: true });
    expect(loadPlates(0, only([{ size: 5, pairs: 1 }], 0))).toMatchObject({
      total: 0,
      perSide: [],
    });
  });

  it('keeps small plates exact in kg and lb', () => {
    expect(loadPlates(22.5, kg)).toMatchObject({ total: 22.5, shortfall: 0 });
    expect(loadPlates(225, DEFAULT_SETUP.lb)).toMatchObject({
      total: 225,
      perSide: [{ size: 45, pairs: 2 }],
    });
    expect(convertPlateWeight(100, 'kg', 'lb')).toBeCloseTo(220.46, 2);
    expect(convertPlateWeight(convertPlateWeight(100, 'kg', 'lb'), 'lb', 'kg')).toBeCloseTo(100);
  });

  it('rejects setups and targets it cannot trust', () => {
    expect(validatePlateSetup(only([{ size: 0, pairs: 1 }]))).toContain('more than 0');
    expect(validatePlateSetup(only([{ size: 5, pairs: 1.5 }]))).toContain('pairs');
    const twice = [
      { size: 5, pairs: 1 },
      { size: 5, pairs: 2 },
    ];
    expect(validatePlateSetup(only(twice))).toContain('once');
    expect(() => loadPlates(Number.NaN, kg)).toThrow('Enter a weight');
  });
});
