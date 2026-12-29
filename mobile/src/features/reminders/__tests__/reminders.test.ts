import { describe, expect, it } from 'vitest';
import type { Schedule, Streak } from '../../streaks/streaks';
import { planReminders, type Reminder, type ReminderState } from '../planReminders';
import { createReminderSync, type Scheduled } from '../reconcile';
import { DEFAULT_REMINDERS, readClock, validReminders } from '../reminderSettings';

const friday = (hour: number, minute = 0) => new Date(2026, 9, 9, hour, minute);
const noStreak: Streak = { count: 0, lastSafeDay: null };
const idle: ReminderState = {
  schedule: null,
  trainedToday: false,
  mealsToday: false,
  coachOn: true,
  training: noStreak,
  habit: noStreak,
};
const on = (patch: Partial<typeof DEFAULT_REMINDERS>) => ({ ...DEFAULT_REMINDERS, ...patch });
const daysOf = (reminders: Reminder[]) => reminders.map((r) => r.key.split('/')[1]!.slice(8));

describe('planning reminders', () => {
  it('plans nothing until something is switched on', () => {
    expect(planReminders(DEFAULT_REMINDERS, idle, friday(9))).toEqual([]);
  });

  it('uses a weekly plan for training days and skips today once trained', () => {
    const weekly: Schedule = {
      shape: 'weekly',
      changedOn: '2026-10-01',
      days: [
        { weekday: 1, restDay: false },
        { weekday: 5, restDay: false },
        { weekday: 6, restDay: true },
      ],
    };
    const settings = on({ workout: { on: true, time: '17:00', days: [2] } });
    const state = { ...idle, schedule: weekly };
    expect(daysOf(planReminders(settings, state, friday(9)))).toEqual(['09', '12']);
    expect(daysOf(planReminders(settings, { ...state, trainedToday: true }, friday(9)))).toEqual([
      '12',
    ]);
    expect(daysOf(planReminders(settings, idle, friday(9)))).toEqual(['13']);
  });

  it('never plans a time that has passed and stops after seven days', () => {
    const settings = on({ meals: { on: true, time: '20:00' } });
    expect(planReminders(settings, idle, friday(9))).toHaveLength(7);
    expect(daysOf(planReminders(settings, idle, friday(20)))[0]).toBe('10');
    expect(daysOf(planReminders(settings, { ...idle, mealsToday: true }, friday(9)))[0]).toBe('10');
    const first = planReminders(settings, idle, friday(9))[0]!;
    expect(first.at).toBe(friday(20).getTime());
  });

  it('warns only on the day a streak would end, once for both kinds', () => {
    const settings = on({ streak: { on: true, time: '18:30' } });
    const state = {
      ...idle,
      training: { count: 6, lastSafeDay: '2026-10-11' },
      habit: { count: 3, lastSafeDay: '2026-10-11' },
    };
    const planned = planReminders(settings, state, friday(9));
    expect(planned).toHaveLength(1);
    expect(planned[0]).toMatchObject({
      key: 'streak/2026-10-11',
      body: 'Train today to keep 6 workouts in a row. Finish your daily habit to keep 3 days in a row.',
    });
    const single = { ...idle, training: { count: 1, lastSafeDay: '2026-10-11' } };
    expect(planReminders(settings, single, friday(9))).toEqual([]);
  });

  it('plans one weekly summary', () => {
    const settings = on({ weekly: { on: true, time: '18:00', day: 7 } });
    expect(daysOf(planReminders(settings, idle, friday(9)))).toEqual(['11']);
  });

  it('nudges to ask the coach only while the coach is on', () => {
    const settings = on({ coach: { on: true, time: '19:00' } });
    expect(planReminders(settings, idle, friday(9))).toHaveLength(7);
    expect(planReminders(settings, { ...idle, coachOn: false }, friday(9))).toEqual([]);
  });
});

describe('settings', () => {
  it('reads the times people type', () => {
    expect(['7:30', '0730', '19.05', '7', ' 23:59 '].map(readClock)).toEqual([
      '07:30',
      '07:30',
      '19:05',
      '07:00',
      '23:59',
    ]);
    expect(['24:00', '7:5', '7:60', 'noon', ''].map(readClock)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
  it('rejects a damaged saved value', () => {
    expect(validReminders(DEFAULT_REMINDERS)).toBe(true);
    expect(validReminders({ ...DEFAULT_REMINDERS, meals: { on: true, time: '25:00' } })).toBe(
      false,
    );
    expect(validReminders({ workout: DEFAULT_REMINDERS.workout })).toBe(false);
  });
});

describe('matching the phone to the plan', () => {
  function phone(permitted = true) {
    const waiting = new Map<string, Scheduled>();
    const calls: string[] = [];
    let next = 0;
    return {
      waiting,
      calls,
      port: {
        list: async () => [...waiting.values()],
        permitted: async () => permitted,
        cancel: async (id: string) => {
          calls.push(`cancel ${waiting.get(id)?.key}`);
          waiting.delete(id);
        },
        schedule: async ({ key, at, body }: Reminder) => {
          calls.push(`schedule ${key}`);
          const id = String((next += 1));
          waiting.set(id, { id, key, at, body });
        },
      },
    };
  }
  const reminder = (key: string, at = 1): Reminder => ({
    key,
    kind: 'meals',
    at,
    title: 'T',
    body: 'B',
  });

  it('changes only what is different', async () => {
    const { port, calls } = phone();
    const sync = createReminderSync(port);
    await sync([reminder('a'), reminder('b')]);
    calls.length = 0;
    await sync([reminder('a'), reminder('b', 2), reminder('c')]);
    expect(calls).toEqual(['cancel b', 'schedule b', 'schedule c']);
  });

  it('clears everything when signed out or no longer allowed', async () => {
    const { port, waiting } = phone();
    const sync = createReminderSync(port);
    await sync([reminder('a')]);
    await sync([]);
    expect(waiting.size).toBe(0);
    const blocked = phone(false);
    await createReminderSync(blocked.port)([reminder('a')]);
    expect(blocked.waiting.size).toBe(0);
  });

  it('finishes only the newest of several quick changes', async () => {
    const { port, waiting } = phone();
    const sync = createReminderSync(port);
    await Promise.all([
      sync([reminder('old')]),
      sync([reminder('middle')]),
      sync([reminder('new')]),
    ]);
    expect([...waiting.values()].map((row) => row.key)).toEqual(['new']);
  });
});
