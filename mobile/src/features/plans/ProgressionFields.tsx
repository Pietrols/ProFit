import { ChipGroup } from '@/ui/ChipGroup';
import { TextField } from '@/ui/TextField';
import { changeRule, type ProgressionForm, type Units } from './progressionForm';

const HINTS: Record<ProgressionForm['rule'], string> = {
  off: 'No suggestions for this exercise.',
  weight: 'When every set hits its reps, ProFit suggests adding this much.',
  range: 'Reps climb from the lowest to the highest, then the weight goes up and reps start again.',
  time: 'When every set lasts its full time, ProFit suggests adding this many seconds.',
};

export function ProgressionFields({
  form,
  change,
  units,
  logsWeight,
  busy,
}: {
  form: ProgressionForm;
  change: (form: ProgressionForm) => void;
  units: Units;
  logsWeight: boolean;
  busy: boolean;
}) {
  const unit = units === 'imperial' ? 'lb' : 'kg';
  return (
    <>
      {logsWeight ? (
        <TextField
          label={`Target weight in ${unit} (optional)`}
          value={form.weight}
          editable={!busy}
          keyboardType="decimal-pad"
          onChangeText={(weight) => change({ ...form, weight })}
        />
      ) : null}
      <ChipGroup
        label="Suggest progress"
        value={form.rule}
        clearable={false}
        disabled={busy}
        options={[
          { value: 'off', label: 'Off' },
          { value: 'weight', label: 'Add weight' },
          { value: 'range', label: 'Rep range' },
          { value: 'time', label: 'Add time' },
        ]}
        hint={HINTS[form.rule]}
        onChange={(rule) => rule && change(changeRule(form, rule, units))}
      />
      {form.rule === 'range' ? (
        <>
          <TextField
            label="Lowest reps"
            value={form.repMin}
            editable={!busy}
            keyboardType="number-pad"
            onChangeText={(repMin) => change({ ...form, repMin })}
          />
          <TextField
            label="Highest reps"
            value={form.repMax}
            editable={!busy}
            keyboardType="number-pad"
            onChangeText={(repMax) => change({ ...form, repMax })}
          />
        </>
      ) : null}
      {form.rule === 'time' || (form.rule !== 'off' && logsWeight) ? (
        <TextField
          label={form.rule === 'time' ? 'Seconds to add' : `Weight to add in ${unit}`}
          value={form.step}
          editable={!busy}
          keyboardType="decimal-pad"
          onChangeText={(step) => change({ ...form, step })}
        />
      ) : null}
    </>
  );
}
