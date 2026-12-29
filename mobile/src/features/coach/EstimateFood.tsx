import { useState } from 'react';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { TextField } from '@/ui/TextField';
import type { FoodInput } from '../nutrition/model';
import { useCoach } from './useCoach';

// Describe a food and the coach fills in the boxes. The result opens in the normal food form, so
// the user checks and corrects the numbers before anything is logged.
export function EstimateFood({ choose }: { choose: (food: FoodInput, note: string) => void }) {
  const { api, enabled } = useCoach();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!enabled) return null;
  async function estimate() {
    setBusy(true);
    setError(null);
    try {
      const { note, ...food } = await api.estimate(text.trim());
      choose(food, note);
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }
  return (
    <Card>
      <TextField
        label="Or describe it to the coach"
        hint="For example: two fist-sized lumps of nshima with beans and a fried egg."
        value={text}
        maxLength={200}
        multiline
        editable={!busy}
        onChangeText={setText}
      />
      <Button
        label={busy ? 'Estimating' : 'Estimate the numbers'}
        variant="secondary"
        disabled={busy || !text.trim()}
        onPress={() => void estimate()}
      />
      {error ? (
        <AppText color="caution" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </Card>
  );
}
