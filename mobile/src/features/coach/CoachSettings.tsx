import { useState } from 'react';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ChipGroup } from '@/ui/ChipGroup';
import type { CoachTone, ProfilePatch } from '../profile/types';

export function CoachSettings({
  tone,
  remaining,
  save,
  clearChat,
}: {
  tone: CoachTone;
  remaining: number | null;
  save: (patch: ProfilePatch) => Promise<void>;
  clearChat: () => void;
}) {
  const [message, setMessage] = useState<string | null>(null);
  async function change(patch: ProfilePatch) {
    setMessage(null);
    try {
      await save(patch);
    } catch (e) {
      setMessage(messageFor(e));
    }
  }
  return (
    <Card>
      <ChipGroup
        label="How it talks"
        value={tone}
        clearable={false}
        options={[
          { value: 'friendly', label: 'Friendly' },
          { value: 'direct', label: 'Direct' },
          { value: 'calm', label: 'Calm' },
        ]}
        onChange={(value) => value && void change({ coachTone: value })}
      />
      {remaining !== null ? (
        <AppText color="text2">
          {remaining} {remaining === 1 ? 'request' : 'requests'} left today
        </AppText>
      ) : null}
      {message ? <AppText color="caution">{message}</AppText> : null}
      <Button label="Clear conversation" variant="secondary" onPress={clearChat} />
      <Button
        label="Turn the coach off"
        variant="secondary"
        onPress={() => void change({ coachEnabled: false })}
      />
    </Card>
  );
}
