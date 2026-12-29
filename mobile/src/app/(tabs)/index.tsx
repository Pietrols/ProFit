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
import { dayTotals, showAmount } from '@/features/nutrition/totals';
import { useNutritionDay } from '@/features/nutrition/useNutrition';
import { CelebrationCard } from '@/features/progress/CelebrationCard';
import { useMilestones } from '@/features/progress/useMilestones';
import { SyncBanner } from '@/features/sync/SyncBanner';
import { CheckInCard } from '@/features/coach/CheckInCard';
import { HabitCard } from '@/features/habit/HabitCard';
import { useStreaks } from '@/features/streaks/useStreaks';
import { HubTile } from '@/features/home/HubTile';
import { TodayCard } from '@/features/home/TodayCard';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';

export default function HomeScreen() {
  const { space } = useAppTheme();
  const { me } = useMe();
  const units = me?.profile.unitSystem ?? 'metric';
  const now = new Date();
  const plans = usePlans();
  const library = useExerciseLibrary();
  const streaks = useStreaks();
  const { celebration, acknowledge } = useMilestones(streaks);
  const food = useNutritionDay(localDay(new Date()));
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
      {celebration ? (
        <CelebrationCard milestone={celebration} dismiss={() => void acknowledge()} />
      ) : null}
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

      <HabitCard
        streaks={streaks}
        nameOf={(id) => library.find(id)?.name ?? 'Exercise no longer in your library'}
      />
      <CheckInCard kind="daily" />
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
            value={showAmount(dayTotals(food.data?.entries ?? []).amounts.kcal)}
            hint="kcal logged today"
            onPress={() => router.navigate('/food')}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <HubTile
            icon="stats-chart-outline"
            label="Progress"
            value={String(streaks.data?.training.count ?? 0)}
            hint={streaks.data?.training.count === 1 ? 'workout in a row' : 'workouts in a row'}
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
