import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { finishQuestion, type ProgressCounts } from './progressWords';

export type FinishChoice = 'completed' | 'abandoned';

// Finishing and abandoning both need a second tap, because neither can be reopened.
export function FinishWorkout({
  counts,
  choice,
  choose,
  finish,
  blocked,
  busy,
}: {
  counts: ProgressCounts;
  choice: FinishChoice | null;
  choose: (choice: FinishChoice | null) => void;
  finish: (choice: FinishChoice) => void;
  blocked: boolean;
  busy: boolean;
}) {
  if (choice)
    return (
      <Card>
        <AppText>
          {choice === 'abandoned'
            ? 'Abandon this workout? Saved sets are kept, but your plan stays on this day.'
            : finishQuestion(counts)}
        </AppText>
        <Button
          label={choice === 'abandoned' ? 'Confirm abandon' : 'Confirm finish'}
          disabled={blocked}
          onPress={() => finish(choice)}
        />
        <Button
          label="Keep training"
          variant="secondary"
          disabled={busy}
          onPress={() => choose(null)}
        />
      </Card>
    );
  return (
    <>
      <Button label="Finish session" disabled={blocked} onPress={() => choose('completed')} />
      <Button
        label="Abandon session"
        disabled={blocked}
        variant="secondary"
        onPress={() => choose('abandoned')}
      />
    </>
  );
}
