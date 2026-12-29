import { useRef, useState } from 'react';
import { View } from 'react-native';
import { messageFor } from '@/lib/api/errors';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { TextField } from '@/ui/TextField';
import { ReportForm } from '../community/ReportForm';
import type { ChatTurn } from './api';
import { MAX_TURNS_KEPT, TURNS_SENT } from './useCoach';

const STARTERS = [
  'How is my training going?',
  'How do I warm up for squats?',
  'What should I eat after training?',
];

export function CoachChat({
  turns,
  setTurns,
  ask,
}: {
  turns: ChatTurn[];
  setTurns: (turns: ChatTurn[]) => void;
  ask: (message: string, history: ChatTurn[]) => Promise<{ reply: string }>;
}) {
  const { colors, radius, space } = useAppTheme();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const sending = useRef(false);

  async function send(message: string) {
    const question = message.trim();
    if (!question || sending.current) return;
    sending.current = true;
    setPending(question);
    setError(null);
    try {
      const { reply } = await ask(question, turns.slice(-TURNS_SENT));
      const answered: ChatTurn[] = [
        ...turns,
        { role: 'user', content: question },
        { role: 'assistant', content: reply },
      ];
      setTurns(answered.slice(-MAX_TURNS_KEPT));
      setText('');
    } catch (e) {
      // The question stays in the box, so nothing has to be typed again.
      setText(question);
      setError(messageFor(e));
    } finally {
      sending.current = false;
      setPending(null);
    }
  }
  const shown: ChatTurn[] = pending ? [...turns, { role: 'user', content: pending }] : turns;
  const lastAnswer = turns.findLast(({ role }) => role === 'assistant')?.content;
  return (
    <View style={{ gap: space.md }}>
      {shown.map((turn, index) => {
        const mine = turn.role === 'user';
        return (
          <View
            key={index}
            accessible
            accessibilityLabel={`${mine ? 'You' : 'Coach'}: ${turn.content}`}
            style={{
              alignSelf: mine ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              padding: space.md,
              borderRadius: radius.md,
              backgroundColor: mine ? colors.surface2 : colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
            }}
          >
            <AppText>{turn.content}</AppText>
          </View>
        );
      })}
      {pending ? (
        <AppText color="text2" accessibilityLiveRegion="polite">
          The coach is thinking
        </AppText>
      ) : null}
      {reporting ? (
        <Card>
          <AppText color="text2">You are reporting: {reporting}</AppText>
          <ReportForm
            subject={{ kind: 'coach', text: reporting }}
            close={() => setReporting(null)}
          />
        </Card>
      ) : lastAnswer ? (
        <Button
          label="Report the last answer"
          variant="secondary"
          onPress={() => setReporting(lastAnswer)}
        />
      ) : null}
      {!shown.length
        ? STARTERS.map((starter) => (
            <Button
              key={starter}
              label={starter}
              variant="secondary"
              onPress={() => void send(starter)}
            />
          ))
        : null}
      {error ? (
        <AppText color="caution" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <TextField
        label="Ask the coach"
        value={text}
        maxLength={1000}
        multiline
        editable={!pending}
        onChangeText={setText}
      />
      <Button label="Send" disabled={!!pending || !text.trim()} onPress={() => void send(text)} />
    </View>
  );
}
