import { useState } from 'react';
import { localDay } from '@/lib/dates';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { dailySetting, useCoach, useStored, weeklySetting } from './useCoach';

const COPY = {
  daily: { title: 'Coach check-in', ask: 'How am I doing?', busy: 'Reading your log' },
  weekly: { title: 'Your week', ask: 'Sum up my week', busy: 'Reading your week' },
};

// A short message about the user's own log. It is asked for with a tap, never on its own, and kept
// for the day so that opening the screen again does not use another request.
export function CheckInCard({ kind }: { kind: 'daily' | 'weekly' }) {
  const { api, userId, enabled } = useCoach();
  const [saved, setSaved] = useStored(userId, kind === 'daily' ? dailySetting : weeklySetting);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!enabled || !saved) return null;
  const today = localDay(new Date());
  const { title, ask, busy: working } = COPY[kind];
  async function checkIn() {
    setBusy(true);
    setError(null);
    try {
      const { message } = await api.checkIn(kind);
      setSaved({ date: today, message });
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <AppText variant="label" color="accent2">
        {title}
      </AppText>
      {saved.date === today ? (
        <AppText accessibilityLiveRegion="polite">{saved.message}</AppText>
      ) : (
        <Button
          label={busy ? working : ask}
          variant="secondary"
          disabled={busy}
          onPress={() => void checkIn()}
        />
      )}
      {error ? (
        <AppText color="caution" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </Card>
  );
}
