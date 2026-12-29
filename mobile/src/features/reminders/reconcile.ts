import type { Reminder } from './planReminders';

export type Scheduled = { id: string; key: string; at: number; body: string };
export type ReminderPort = {
  list(): Promise<Scheduled[]>;
  schedule(reminder: Reminder): Promise<void>;
  cancel(id: string): Promise<void>;
  permitted(): Promise<boolean>;
};

const signature = (reminder: Pick<Scheduled, 'key' | 'at' | 'body'>) =>
  JSON.stringify([reminder.key, reminder.at, reminder.body]);

// Makes the phone's waiting reminders match the plan. Unchanged ones are left alone. Runs one at a
// time, and only the newest plan is worth finishing.
export function createReminderSync(port: ReminderPort) {
  let latest = 0;
  let queue: Promise<void> = Promise.resolve();
  return (wanted: readonly Reminder[]): Promise<void> => {
    const run = (latest += 1);
    const work = queue.then(async () => {
      if (run !== latest) return;
      const target = wanted.length && (await port.permitted()) ? wanted : [];
      const keep = new Map(target.map((reminder) => [signature(reminder), reminder]));
      for (const waiting of await port.list())
        if (!keep.delete(signature(waiting))) await port.cancel(waiting.id);
      for (const reminder of keep.values()) {
        if (run !== latest) return;
        await port.schedule(reminder);
      }
    });
    queue = work.catch(() => undefined);
    return work;
  };
}
