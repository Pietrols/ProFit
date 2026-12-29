import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { alertAdvice, type AlertAdvice } from './alertStatus';
import { openAlertSettings, openExactAlarmSettings, readAlertPermission } from './permission';

// Shows whether alerts will arrive. Checked again when the app comes back from phone settings.
export function AlertStatus({
  enable,
  busy = false,
}: {
  enable: () => Promise<void>;
  busy?: boolean;
}) {
  const [advice, setAdvice] = useState<AlertAdvice | null>(null);
  const [asking, setAsking] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setAdvice(alertAdvice(await readAlertPermission()));
    } catch {
      setAdvice(null);
    }
  }, []);
  useEffect(() => {
    const check = () => void refresh();
    const first = setTimeout(check, 0);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearTimeout(first);
      subscription.remove();
    };
  }, [refresh]);

  async function turnOn() {
    setAsking(true);
    try {
      await enable();
    } finally {
      await refresh();
      setAsking(false);
    }
  }
  if (!advice) return null;
  return (
    <>
      <AppText
        variant="caption"
        color={advice.state === 'blocked' ? 'caution' : 'text2'}
        accessibilityLiveRegion="polite"
      >
        {advice.text}
      </AppText>
      {advice.action === 'enable' ? (
        <Button
          label="Turn on alerts"
          variant="secondary"
          disabled={busy || asking}
          onPress={() => void turnOn()}
        />
      ) : null}
      {advice.action === 'settings' ? (
        <Button
          label="Open phone settings"
          variant="secondary"
          onPress={() => void openAlertSettings()}
        />
      ) : null}
      {advice.exactAlarmSetting ? (
        <Button
          label="Alarm settings"
          variant="secondary"
          onPress={() => void openExactAlarmSettings()}
        />
      ) : null}
    </>
  );
}
