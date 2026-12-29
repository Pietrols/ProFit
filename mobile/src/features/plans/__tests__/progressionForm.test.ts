import { expect, it } from 'vitest';
import { changeRule, progressionForm, readProgression } from '../progressionForm';
import { validateProgression } from '../progressionRules';
import type { Progression } from '../types';

const range: Progression = { rule: 'range', step: 2.5, repMin: 8, repMax: 12 };

it('round trips a rule and weight in both unit systems without drift', () => {
  const source = { targetWeightKg: 61.23, progression: range };
  for (const units of ['metric', 'imperial'] as const)
    expect(readProgression(progressionForm(source, units), source, units)).toEqual(source);
  expect(progressionForm(source, 'imperial').step).toBe('5.51');
});

it('reads typed pounds as kilograms and commas as decimals', () => {
  const empty = { targetWeightKg: null, progression: null };
  const form = { ...progressionForm(empty, 'imperial'), weight: '135', rule: 'weight' as const };
  const saved = readProgression({ ...form, step: '5' }, empty, 'imperial');
  expect(saved.targetWeightKg).toBeCloseTo(61.23, 2);
  expect(saved.progression?.step).toBeCloseTo(2.268, 3);
  expect(readProgression({ ...form, weight: '22,5' }, empty, 'metric').targetWeightKg).toBe(22.5);
  expect(() => readProgression({ ...form, weight: 'heavy' }, empty, 'metric')).toThrow('number');
});

it('starts a new rule with a usable step and leaves mistakes to the validator', () => {
  const off = progressionForm({ targetWeightKg: null, progression: null }, 'metric');
  expect(changeRule(off, 'time', 'metric').step).toBe('5');
  expect(changeRule(changeRule(off, 'time', 'metric'), 'weight', 'metric').step).toBe('2.5');
  const bad = readProgression(
    { ...off, rule: 'range', repMin: '12', repMax: '8' },
    { targetWeightKg: null, progression: null },
    'metric',
  );
  expect(validateProgression(bad.progression!)).toContain('above the lowest');
  expect(readProgression(off, { targetWeightKg: 50, progression: range }, 'metric')).toEqual({
    targetWeightKg: null,
    progression: null,
  });
});
