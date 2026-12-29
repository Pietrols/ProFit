import { useState } from 'react';
import { AlertStatus } from '@/features/notifications/AlertStatus';
import { askForAlerts } from '@/features/notifications/permission';
import { useCoach } from '@/features/coach/useCoach';
import { ReminderCard } from '@/features/reminders/ReminderCard';
import { useReminders } from '@/features/reminders/Reminders';
import type { ReminderKind, ReminderSettings } from '@/features/reminders/reminderSettings';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import { ChipGroup } from '@/ui/ChipGroup';
import { MultiChipGroup } from '@/ui/MultiChipGroup';
import { Screen } from '@/ui/Screen';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, index) => ({
  value: index + 1,
  label,
}));

export default function RemindersScreen() {
  const { settings, save, replan } = useReminders();
  const { enabled: coachOn } = useCoach();
  const [error, setError] = useState<string | null>(null);
  if (!settings) return <Screen title="Reminders">{null}</Screen>;

  async function change<K extends ReminderKind>(kind: K, patch: Partial<ReminderSettings[K]>) {
    if (!settings) return;
    setError(null);
    try {
      await save({ ...settings, [kind]: { ...settings[kind], ...patch } });
      // Turning a reminder on is the moment to ask, because the reason is on screen.
      if (patch.on && !(await askForAlerts()))
        setError('Notifications are off, so reminders cannot arrive yet.');
      replan();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this reminder.');
    }
  }
  const { workout, meals, streak, weekly, coach } = settings;
  return (
    <Screen title="Reminders">
      <Card>
        <AlertStatus
          enable={async () => {
            await askForAlerts();
            replan();
          }}
        />
        {error ? <AppText color="caution">{error}</AppText> : null}
        <AppText variant="caption" color="text2">
          Reminders stop when you have already done the thing, and a week after you last opened
          ProFit.
        </AppText>
      </Card>
      <ReminderCard
        label="Workout"
        hint="Skipped once you have trained that day."
        value={workout}
        change={(patch) => void change('workout', patch)}
      >
        <MultiChipGroup
          label="Days"
          options={DAYS}
          values={workout.days}
          onToggle={(day) =>
            void change('workout', {
              days: workout.days.includes(day)
                ? workout.days.filter((value) => value !== day)
                : [...workout.days, day],
            })
          }
          hint="A weekly plan uses its own training days instead."
        />
      </ReminderCard>
      <ReminderCard
        label="Meals"
        hint="Only when nothing is logged that day."
        value={meals}
        change={(patch) => void change('meals', patch)}
      />
      <ReminderCard
        label="Streak"
        hint="Only on the day a streak of two or more would end."
        value={streak}
        change={(patch) => void change('streak', patch)}
      />
      <ReminderCard
        label="Weekly summary"
        hint="A nudge to look back at your week."
        value={weekly}
        change={(patch) => void change('weekly', patch)}
      >
        <ChipGroup
          label="Day"
          options={DAYS}
          value={weekly.day}
          clearable={false}
          onChange={(day) => day && void change('weekly', { day })}
        />
      </ReminderCard>
      {coachOn ? (
        <ReminderCard
          label="Coach check-in"
          hint="A daily nudge to ask how you are doing."
          value={coach}
          change={(patch) => void change('coach', patch)}
        />
      ) : null}
    </Screen>
  );
}
