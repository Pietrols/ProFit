import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { granted } from '../notifications/permission.native';
import { REMINDER_MARKER } from '../notifications/markers';
import type { ReminderPort, Scheduled } from './reconcile';
import type { ReminderKind } from './reminderSettings';

const channelId = 'reminders';

export const reminderPort: ReminderPort = {
  async list() {
    const waiting: Scheduled[] = [];
    for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
      const { data } = content;
      if (data?.kind !== REMINDER_MARKER) continue;
      waiting.push({
        id: identifier,
        key: String(data.key),
        at: Number(data.at),
        body: content.body ?? '',
      });
    }
    return waiting;
  },
  cancel: Notifications.cancelScheduledNotificationAsync,
  permitted: async () => granted(await Notifications.getPermissionsAsync()),
  async schedule({ key, kind, at, title, body }) {
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync(channelId, {
        name: 'Reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { kind: REMINDER_MARKER, reminder: kind, key, at } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(at),
        channelId,
      },
    });
  },
};

// Calls back when someone taps a reminder, including the tap that opened the app.
export function onReminderOpened(open: (kind: ReminderKind) => void): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    const data = response?.notification.request.content.data;
    if (data?.kind !== REMINDER_MARKER) return;
    Notifications.clearLastNotificationResponse();
    open(data.reminder as ReminderKind);
  };
  handle(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}
