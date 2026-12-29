import { lastCompletion } from '@/features/workouts/logic';
import { useWorkoutOverview } from '@/features/workouts/useWorkoutOverview';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useExerciseLibrary } from '@/features/exercises/useExerciseLibrary';
import { activePlan, todaysDay } from '@/features/plans/logic';
import { PlanState } from '@/features/plans/PlanState';
import { usePlans } from '@/features/plans/usePlans';
import { localDay } from '@/lib/dates';
import { useMe } from '@/features/auth/AuthProvider';
import { formatHomeDate, greetingFor } from '@/features/home/greeting';
import { NextTargets } from '@/features/progression/NextTargets';
import { SyncBanner } from '@/features/sync/SyncBanner';
import { HubTile } from '@/features/home/HubTile';
import { TodayCard } from '@/features/home/TodayCard';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

export default function HomeScreen() {
  const { space } = useAppTheme();
  const { me } = useMe();
  const units = me?.profile.unitSystem ?? 'metric';
  const now = new Date();
  const plans = usePlans();
  const library = useExerciseLibrary();
  const plan = plans.data ? activePlan(plans.data.plans) : null;
  const workouts = useWorkoutOverview(plan?.id ?? null, !!plans.data);
  if (
    plans.error ||
    library.error ||
    workouts.error ||
    !plans.data ||
    !library.exercises ||
    !workouts.data
  )
    return (
      <PlanState
        error={plans.error ?? library.error ?? workouts.error}
        retry={() => {
          plans.retry();
          library.retry();
          workouts.retry();
        }}
      />
    );
  const day = plan
    ? todaysDay(
        plan,
        plans.data.days,
        lastCompletion(
          plan.id,
          workouts.data.latestCompletion ? [workouts.data.latestCompletion] : [],
        ),
        localDay(now),
      )
    : null;
  const exercises = plans.data.exercises.filter((e) => e.dayId === day?.id);

  return (
    <Screen eyebrow={formatHomeDate(now)} title={greetingFor(now.getHours(), me?.user.displayName)}>
      <SyncBanner />
      {!day
        ? workouts.data.active.map((session) => (
            <Button
              key={session.id}
              label={`Resume ${session.snapshot.dayName}`}
              onPress={() =>
                router.push({ pathname: '/workouts/[id]', params: { id: session.id } })
              }
            />
          ))
        : null}
      {!day && workouts.data.hasMoreActive ? (
        <AppText color="text2">
          More active workouts are saved. Finish or abandon these before starting another.
        </AppText>
      ) : null}
      <TodayCard
        plan={plan}
        day={day}
        exercises={exercises}
        library={library}
        workouts={workouts}
        units={units}
      />

      {day && !day.restDay ? (
        <NextTargets
          dayId={day.id}
          units={units}
          nameOf={(id) => library.find(id)?.name ?? 'Exercise'}
          onAccepted={plans.retry}
        />
      ) : null}

      <Card>
        <AppText variant="label" color="accent2">
          Every day
        </AppText>
        <AppText variant="title">Daily habit</AppText>
        {plans.data.habit.length ? (
          plans.data.habit.map((id, index) => (
            <AppText key={`${index}/${id}`}>
              {library.find(id)?.name ?? 'Exercise no longer in your library'}
            </AppText>
          ))
        ) : (
          <AppText color="text2">Add exercises for a routine you want to see every day.</AppText>
        )}
        <Button
          label="Edit daily habit"
          variant="secondary"
          onPress={() => router.push('/plans/habit')}
        />
      </Card>
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <HubTile
            icon="barbell-outline"
            label="Workouts"
            value={String(plans.data.plans.length)}
            hint="saved plans"
            onPress={() => router.navigate('/train')}
          />
          <HubTile
            icon="restaurant-outline"
            label="Meals"
            value="0"
            hint="kcal logged today"
            onPress={() => router.navigate('/food')}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <HubTile
            icon="stats-chart-outline"
            label="Progress"
            value="0"
            hint="day streak"
            onPress={() => router.push('/progress')}
          />
          <HubTile
            icon="chatbubble-ellipses-outline"
            label="Coach"
            value="Ask"
            hint="your training coach"
            onPress={() => router.push('/coach')}
          />
        </View>
      </View>
    </Screen>
  );
}
