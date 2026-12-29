import { kgToLb, lbToKg } from '../weight/units';
import type { PlanExercise, Progression } from './types';

// The plan editor's text boxes for a target weight and a progression rule, in the user's units.

export type Units = 'metric' | 'imperial';
export type ProgressionForm = {
  weight: string;
  rule: Progression['rule'] | 'off';
  step: string;
  repMin: string;
  repMax: string;
};
type Source = Pick<PlanExercise, 'targetWeightKg' | 'progression'>;

const shown = (kg: number, units: Units) =>
  String(Math.round((units === 'imperial' ? kgToLb(kg) : kg) * 100) / 100);
const defaultStep = (rule: ProgressionForm['rule'], units: Units) => {
  if (rule === 'time') return '5';
  return units === 'imperial' ? '5' : '2.5';
};

export function progressionForm(source: Source, units: Units): ProgressionForm {
  const { targetWeightKg, progression } = source;
  const rule = progression?.rule ?? 'off';
  const step = progression
    ? progression.rule === 'time'
      ? String(progression.step)
      : shown(progression.step, units)
    : defaultStep(rule, units);
  return {
    weight: targetWeightKg === null ? '' : shown(targetWeightKg, units),
    rule,
    step,
    repMin: progression?.repMin == null ? '' : String(progression.repMin),
    repMax: progression?.repMax == null ? '' : String(progression.repMax),
  };
}

// Switching between load and time needs a step that makes sense for the new rule.
export function changeRule(
  form: ProgressionForm,
  rule: ProgressionForm['rule'],
  units: Units,
): ProgressionForm {
  const keepStep =
    rule === form.rule || rule === 'off' || (rule !== 'time' && form.rule !== 'time');
  return { ...form, rule, step: keepStep && form.step ? form.step : defaultStep(rule, units) };
}

const read = (text: string) => {
  const value = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : Number.NaN;
};

// Values the user did not touch keep their exact stored kilograms through the unit conversion.
export function readProgression(form: ProgressionForm, source: Source, units: Units): Source {
  const before = progressionForm(source, units);
  const toKg = (text: string) => (units === 'imperial' ? lbToKg(read(text)) : read(text));
  const targetWeightKg = !form.weight.trim()
    ? null
    : form.weight === before.weight
      ? source.targetWeightKg
      : toKg(form.weight);
  if (Number.isNaN(targetWeightKg)) throw new Error('Enter the target weight as a number.');
  if (form.rule === 'off') return { targetWeightKg, progression: null };
  const unchanged = form.step === before.step && form.rule === before.rule && source.progression;
  const typed = form.rule === 'time' ? read(form.step) : toKg(form.step.trim() || '0');
  const range = form.rule === 'range';
  return {
    targetWeightKg,
    progression: {
      rule: form.rule,
      step: unchanged ? source.progression!.step : typed,
      repMin: range ? read(form.repMin) : null,
      repMax: range ? read(form.repMax) : null,
    },
  };
}
