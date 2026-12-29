import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { AlertPermission } from './alertStatus';

export function granted(permission: Notifications.NotificationPermissionsStatus): boolean {
  return Platform.OS === 'ios'
    ? permission.ios?.status === Notifications.IosAuthorizationStatus.AUTHORIZED
    : permission.granted;
}

export async function readAlertPermission(): Promise<AlertPermission> {
  const permission = await Notifications.getPermissionsAsync();
  return {
    supported: true,
    granted: granted(permission),
    canAskAgain: permission.canAskAgain,
    androidApi: Platform.OS === 'android' ? Number(Platform.Version) : null,
  };
}

// Asks once if the phone allows it. Returns whether notifications are on afterwards.
export async function askForAlerts(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (granted(current) || !current.canAskAgain) return granted(current);
  return granted(
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    }),
  );
}

export const openAlertSettings = () => Linking.openSettings();

// Android's "Alarms and reminders" list. Falls back to the app's own settings page.
export async function openExactAlarmSettings(): Promise<void> {
  try {
    await Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM');
  } catch {
    await Linking.openSettings();
  }
}
