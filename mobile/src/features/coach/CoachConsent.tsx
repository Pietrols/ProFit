import { useState } from 'react';
import { messageFor } from '@/lib/api/errors';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';

const SHARED = [
  'Your goal, experience, where and how often you train, and your age',
  'The limits or injuries you wrote in your profile',
  'Your active plan and your workouts from the last four weeks',
  'Your average calories and protein from the last week',
  'Your body weight trend from the last four weeks',
  'What you write to the coach',
];

// Shown before anything is sent. The list matches backend/src/coach/context.ts.
export function CoachConsent({ turnOn }: { turnOn: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await turnOn();
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }
  return (
    <>
      <AppText>
        The coach is an AI. It answers questions, writes plans and reviews your training. It only
        suggests: you decide what goes into your plan.
      </AppText>
      <Card>
        <AppText variant="title">What it is sent</AppText>
        {SHARED.map((item) => (
          <AppText key={item}>• {item}</AppText>
        ))}
        <AppText color="text2">
          This goes through the ProFit server to an outside AI company when you use the coach. Your
          name, email, photos and notes are never sent.
        </AppText>
      </Card>
      <Card>
        <AppText variant="title">Good to know</AppText>
        <AppText>
          It can be wrong. It is not a doctor or dietitian. If something hurts, stop and see a
          professional.
        </AppText>
        <AppText color="text2">
          You can turn it off at any time. Everything else in ProFit works without it.
        </AppText>
        {error ? <AppText color="caution">{error}</AppText> : null}
        <Button
          label={busy ? 'Turning on' : 'Turn the coach on'}
          disabled={busy}
          onPress={() => void accept()}
        />
      </Card>
    </>
  );
}
