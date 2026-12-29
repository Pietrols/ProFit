import { router } from 'expo-router';
import { useState } from 'react';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import type { ReportSubject } from './api';
import { ReportForm } from './ReportForm';
import { useCommunityApi } from './useOnline';

// Under someone else's share or profile: report it, or block the person behind it.
export function SafetyCard({
  subject,
  person,
}: {
  subject: ReportSubject;
  person: { id: string; name: string };
}) {
  const api = useCommunityApi();
  const [open, setOpen] = useState<'report' | 'block' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function block() {
    setBusy(true);
    setError(null);
    try {
      await api.block(person.id, true);
      router.dismissTo('/community');
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }
  return (
    <Card>
      {open === 'report' ? (
        <ReportForm subject={subject} close={() => setOpen(null)} />
      ) : open === 'block' ? (
        <>
          <AppText>
            You and {person.name} will no longer see each other or anything either of you shared.
            They are not told. You can undo it in your public profile.
          </AppText>
          {error ? <AppText color="caution">{error}</AppText> : null}
          <Button
            label={busy ? 'Blocking' : `Block ${person.name}`}
            disabled={busy}
            onPress={() => void block()}
          />
          <Button
            label="Cancel"
            variant="secondary"
            disabled={busy}
            onPress={() => setOpen(null)}
          />
        </>
      ) : (
        <>
          <Button label="Report" variant="secondary" onPress={() => setOpen('report')} />
          <Button
            label={`Block ${person.name}`}
            variant="secondary"
            onPress={() => setOpen('block')}
          />
        </>
      )}
    </Card>
  );
}
