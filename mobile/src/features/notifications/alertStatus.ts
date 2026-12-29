// What to tell someone about their alerts, in plain words. Pure, so every phone state is tested.

export type AlertPermission = {
  supported: boolean;
  granted: boolean;
  canAskAgain: boolean;
  // Android version number (API level), or null on other platforms.
  androidApi: number | null;
};

export type AlertAdvice = {
  state: 'on' | 'ask' | 'blocked' | 'unsupported';
  text: string;
  action: 'enable' | 'settings' | null;
  // Android lets people choose whether an app may ring at the exact second. The installed
  // notification module cannot read that choice, so it is offered, never claimed.
  exactAlarmSetting: boolean;
};

const EXACT_ALARM_SETTING_FROM = 31; // Android 12

export function alertAdvice(permission: AlertPermission): AlertAdvice {
  const { supported, granted, canAskAgain, androidApi } = permission;
  if (!supported)
    return {
      state: 'unsupported',
      text: 'Alerts need the Android or iPhone app. Timers still run here.',
      action: null,
      exactAlarmSetting: false,
    };
  if (granted) {
    const exactAlarmSetting = androidApi !== null && androidApi >= EXACT_ALARM_SETTING_FROM;
    return {
      state: 'on',
      text: exactAlarmSetting
        ? 'Alerts are on. If they come late, allow alarms for ProFit in your phone settings.'
        : 'Alerts are on. Silent mode can still hide them.',
      action: null,
      exactAlarmSetting,
    };
  }
  if (canAskAgain)
    return {
      state: 'ask',
      text: 'Alerts are off. Turn them on to hear when your rest ends while the screen is off.',
      action: 'enable',
      exactAlarmSetting: false,
    };
  return {
    state: 'blocked',
    text: 'Notifications are blocked for ProFit. Allow them in your phone settings.',
    action: 'settings',
    exactAlarmSetting: false,
  };
}
