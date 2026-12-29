import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import type { Exercise } from '../exercises/types';
import { targetSummary } from '../plans/logic';
import { refName, type Bundle } from './bundle';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Everything a share contains. The same view is the preview before sharing.
export function BundleView({
  bundle,
  find,
}: {
  bundle: Bundle;
  find: (exerciseId: string) => Exercise | null;
}) {
  return (
    <>
      {bundle.days.map((day, index) => (
        <Card key={index}>
          <AppText variant="label" color="text2">
            {day.weekday ? WEEKDAYS[day.weekday - 1] : `Day ${index + 1}`}
          </AppText>
          <AppText variant="title">{day.name}</AppText>
          {day.restDay ? <AppText color="text2">Rest day</AppText> : null}
          {day.exercises.map((exercise, position) => (
            <AppText key={position}>
              {refName(bundle, exercise.ref, find)}
              <AppText color="text2">
                {'  '}
                {targetSummary(
                  { ...exercise, targetWeightKg: null, dayId: '', exerciseId: '', position },
                  bundle.difficulty,
                )}
              </AppText>
            </AppText>
          ))}
        </Card>
      ))}
    </>
  );
}
