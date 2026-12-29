import type { AlertPermission } from './alertStatus';

// The web preview has no scheduled notifications.
export async function readAlertPermission(): Promise<AlertPermission> {
  return { supported: false, granted: false, canAskAgain: false, androidApi: null };
}
export const askForAlerts = async () => false;
export const openAlertSettings = async () => {};
export const openExactAlarmSettings = async () => {};
