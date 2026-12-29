import type { ReminderPort } from './reconcile';
import type { ReminderKind } from './reminderSettings';

// The web preview has no scheduled notifications.
export const reminderPort: ReminderPort = {
  list: async () => [],
  cancel: async () => {},
  permitted: async () => false,
  schedule: async () => {},
};
export const onReminderOpened = (_open: (kind: ReminderKind) => void) => () => {};
