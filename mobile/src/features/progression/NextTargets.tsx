import { useState } from 'react';
import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import type { PlanExercise } from '../plans/types';
import { formatLoad } from '../weight/units';
import type { UnitSystem } from '../profile/types';
import { suggestNext, type Suggestion } from './progression';
import { useProgression } from './useProgression';

// "Next time" for one plan day. Shows only what the last session earned and changes nothing alone.
export function NextTargets({
  dayId,
  nameOf,
  units,
  onAccepted,
}: {
  dayId: string;
  nameOf: (exerciseId: string) => string;
  units: UnitSystem;
  onAccepted?: () => void;
}) {
  const progress = useProgression(dayId);
  const { rows, dismissed } = progress;
  if (progress.error)
    return <AppText color="text2">Suggestions are unavailable: {progress.error}</AppText>;
  if (!rows || !dismissed) return null;
  const suggestions = rows.flatMap(({ exercise, history }) => {
    const suggestion = suggestNext(exercise, history, (kg) => formatLoad(kg, units));
    return suggestion && dismissed[exercise.id] !== suggestion.sessionId
      ? [{ exercise, suggestion }]
      : [];
  });
  if (!suggestions.length) return null;
  return (
    <Card>
      <AppText variant="label" color="accent2">
        Next time
      </AppText>
      {suggestions.map(({ exercise, suggestion }) => (
        <SuggestionRow
          key={exercise.id}
          name={nameOf(exercise.exerciseId)}
          exercise={exercise}
          suggestion={suggestion}
          accept={async (row, value) => {
            await progress.accept(row, value);
            onAccepted?.();
          }}
          dismiss={progress.dismiss}
        />
      ))}
    </Card>
  );
}

type Act = (exercise: PlanExercise, suggestion: Suggestion) => Promise<void>;

function SuggestionRow({
  name,
  exercise,
  suggestion,
  accept,
  dismiss,
}: {
  name: string;
  exercise: PlanExercise;
  suggestion: Suggestion;
  accept: Act;
  dismiss: Act;
}) {
  const { space } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: Act) {
    setBusy(true);
    setError(null);
    try {
      await action(exercise, suggestion);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this target.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: space.xs, paddingVertical: space.sm }}>
      <AppText variant="bodyStrong">{name}</AppText>
      <AppText color={suggestion.change ? 'accent2' : 'text'}>{suggestion.headline}</AppText>
      <AppText color="text2">{suggestion.reason}</AppText>
      {error ? <AppText color="caution">{error}</AppText> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs }}>
        {suggestion.change ? (
          <Button
            label="Use this"
            accessibilityLabel={`Use this for ${name}`}
            disabled={busy}
            onPress={() => void run(accept)}
          />
        ) : null}
        <Button
          label={suggestion.change ? 'Not now' : 'Got it'}
          accessibilityLabel={`${suggestion.change ? 'Not now' : 'Got it'}, ${name}`}
          variant="secondary"
          disabled={busy}
          onPress={() => void run(dismiss)}
        />
      </View>
    </View>
  );
}
