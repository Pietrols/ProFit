import { useState } from 'react';
import { messageFor } from '@/lib/api/errors';
import { randomId } from '@/lib/randomId';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { ChipGroup } from '@/ui/ChipGroup';
import { TextField } from '@/ui/TextField';
import type { ReportReason, ReportSubject } from './api';
import { REPORT_REASONS } from './rules';
import { useCommunityApi } from './useOnline';

// Flags something for a person to look at. Sending twice after a lost answer counts once.
export function ReportForm({ subject, close }: { subject: ReportSubject; close: () => void }) {
  const api = useCommunityApi();
  const [id] = useState(randomId);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'open' | 'busy' | 'sent'>('open');
  const [error, setError] = useState<string | null>(null);
  async function send() {
    if (!reason) return;
    setState('busy');
    setError(null);
    try {
      await api.report({ ...subject, id, reason, note: note.trim() });
      setState('sent');
    } catch (e) {
      setError(messageFor(e));
      setState('open');
    }
  }
  if (state === 'sent')
    return (
      <>
        <AppText color="accent2" accessibilityLiveRegion="polite">
          Thank you. A person will look at it.
        </AppText>
        <Button label="Close" variant="secondary" onPress={close} />
      </>
    );
  return (
    <>
      <ChipGroup
        label="What is wrong?"
        value={reason}
        options={REPORT_REASONS}
        onChange={setReason}
      />
      <TextField
        label="Anything to add? (optional)"
        value={note}
        maxLength={500}
        multiline
        editable={state === 'open'}
        onChangeText={setNote}
      />
      {error ? (
        <AppText color="caution" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <Button
        label={state === 'busy' ? 'Sending' : 'Send report'}
        disabled={!reason || state === 'busy'}
        onPress={() => void send()}
      />
      <Button label="Cancel" variant="secondary" disabled={state === 'busy'} onPress={close} />
    </>
  );
}
