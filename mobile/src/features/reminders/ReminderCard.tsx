import { useState, type ReactNode } from 'react';
import { Card } from '@/ui/Card';
import { SwitchRow } from '@/ui/SwitchRow';
import { TextField } from '@/ui/TextField';
import { readClock } from './reminderSettings';

// One reminder: a switch, its time and anything extra it needs. The time saves when it is valid.
export function ReminderCard({
  label,
  hint,
  value,
  change,
  children,
}: {
  label: string;
  hint: string;
  value: { on: boolean; time: string };
  change: (patch: { on?: boolean; time?: string }) => void;
  children?: ReactNode;
}) {
  const [text, setText] = useState(value.time);
  const [error, setError] = useState<string | null>(null);
  function finish() {
    const time = readClock(text);
    if (!time) {
      setError('Use a time like 17:00.');
      return;
    }
    setError(null);
    setText(time);
    if (time !== value.time) change({ time });
  }
  return (
    <Card>
      <SwitchRow label={label} hint={hint} value={value.on} onChange={(on) => change({ on })} />
      {value.on ? (
        <>
          <TextField
            label={`Time for ${label.toLowerCase()}`}
            value={text}
            error={error}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            onChangeText={setText}
            onBlur={finish}
            onSubmitEditing={finish}
          />
          {children}
        </>
      ) : null}
    </Card>
  );
}
