import { AppText } from '@/ui/AppText';
import { logsSides } from './sides';
import type { SetLog } from './types';
import { fieldLabel, setDraft, type DraftField, type Units } from './workoutForm';

export function LoggedSetValues({
  log,
  units,
}: {
  log: Pick<SetLog, 'logFields' | 'values'>;
  units: Units;
}) {
  const shown = setDraft(log.values, units);
  const sides = logsSides(log.logFields);
  const fields = log.logFields.flatMap((field): DraftField[] => {
    if (field === 'sides') return [];
    return field === 'reps' && sides ? ['repsLeft', 'repsRight'] : [field];
  });
  return (
    <>
      {fields.map((field) => (
        <AppText key={field} color="text2">
          {fieldLabel(field, units, sides)}:{' '}
          {field === 'done' && log.values.done !== undefined
            ? log.values.done
              ? 'Yes'
              : 'No'
            : (shown[field] ?? 'Not recorded')}
        </AppText>
      ))}
    </>
  );
}
