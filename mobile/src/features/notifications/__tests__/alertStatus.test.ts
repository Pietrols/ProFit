import { describe, expect, it } from 'vitest';
import { alertAdvice, type AlertPermission } from '../alertStatus';

const phone: AlertPermission = {
  supported: true,
  granted: true,
  canAskAgain: true,
  androidApi: 34,
};

describe('alert status', () => {
  it('offers the exact alarm setting only where Android has one', () => {
    expect(alertAdvice(phone)).toMatchObject({
      state: 'on',
      action: null,
      exactAlarmSetting: true,
    });
    expect(alertAdvice({ ...phone, androidApi: 30 }).exactAlarmSetting).toBe(false);
    expect(alertAdvice({ ...phone, androidApi: null }).exactAlarmSetting).toBe(false);
  });

  it('asks when it can, and points to settings once the phone will not ask again', () => {
    expect(alertAdvice({ ...phone, granted: false })).toMatchObject({
      state: 'ask',
      action: 'enable',
    });
    expect(alertAdvice({ ...phone, granted: false, canAskAgain: false })).toMatchObject({
      state: 'blocked',
      action: 'settings',
      exactAlarmSetting: false,
    });
  });

  it('never offers a button where alerts cannot work', () => {
    expect(alertAdvice({ ...phone, supported: false })).toMatchObject({
      state: 'unsupported',
      action: null,
    });
  });
});
