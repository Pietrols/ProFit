import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import type { useExerciseLibrary } from '../exercises/useExerciseLibrary';
import { targetSummary } from '../plans/logic';
import type { Plan, PlanDay, PlanExercise } from '../plans/types';
import type { UnitSystem } from '../profile/types';
import { formatLoad } from '../weight/units';
import { RestDayDone } from '../workouts/RestDayAction';
import { StartWorkout } from '../workouts/StartWorkout';
import type { WorkoutOverviewState } from '../workouts/useWorkoutOverview';

// Home's main card: the next session in the active plan, or a way to pick a plan.
export function TodayCard({
  plan,
  day,
  exercises,
  library,
  workouts,
  units,
}: {
  plan: Plan | null;
  day: PlanDay | null;
  exercises: PlanExercise[];
  library: ReturnType<typeof useExerciseLibrary>;
  workouts: WorkoutOverviewState;
  units: UnitSystem;
}) {
  if (!plan)
    return (
      <Card>
        <AppText variant="label" color="accent">
          Today
        </AppText>
        <AppText variant="title">No active plan</AppText>
        <AppText color="text2">
          Choose a starter plan or make your own. Activate it to see your next day here.
        </AppText>
        <Button label="Pick a starter plan" onPress={() => router.push('/plans')} />
      </Card>
    );
  const resting = !day || day.restDay;
  return (
    <Card>
      <AppText variant="label" color="accent">
        Today
      </AppText>
      <RestDayDone workouts={workouts} />
      <AppText variant="title">{day?.name ?? 'Rest day'}</AppText>
      <AppText color="text2">
        {plan.name} · {plan.difficulty}
      </AppText>
      {resting ? (
        <AppText color="text2">
          No training scheduled today. Your daily habit is still here.
        </AppText>
      ) : null}
      {!resting && !exercises.length ? (
        <AppText color="text2">Add exercises and targets to this day.</AppText>
      ) : null}
      {!resting
        ? exercises.map((exercise) => (
            <View key={exercise.id}>
              <AppText variant="bodyStrong">
                {library.find(exercise.exerciseId)?.name ?? 'Exercise no longer in your library'}
              </AppText>
              <AppText color="text2">
                {targetSummary(exercise, plan.difficulty, (kg) => formatLoad(kg, units))}
              </AppText>
            </View>
          ))
        : null}
      {day ? (
        <StartWorkout
          plan={plan}
          day={day}
          exercises={exercises}
          names={new Map((library.exercises ?? []).map((e) => [e.id, e.name]))}
          workouts={workouts}
        />
      ) : null}
      <Button
        label="View today's day"
        variant="secondary"
        onPress={() =>
          day
            ? router.push({ pathname: '/plans/day', params: { id: day.id } })
            : router.push({ pathname: '/plans/form', params: { id: plan.id } })
        }
      />
    </Card>
  );
}
