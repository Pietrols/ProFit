import { useState } from 'react';
import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { PlateSetupForm } from './PlateSetupForm';
import { describePlates, loadPlates, type PlateUnit } from './plates';
import { usePlateSetup } from './usePlateSetup';

// Shows what to put on the bar for the weight in the box. It never changes the weight by itself.
export function PlateCalculator({
  weight,
  unit,
  busy,
  apply,
}: {
  weight: string;
  unit: PlateUnit;
  busy: boolean;
  apply: (weight: string) => void;
}) {
  const { space } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const plates = usePlateSetup(unit);
  return (
    <View style={{ gap: space.sm }}>
      <Button
        label={open ? 'Hide plates' : 'Plates for this weight'}
        variant="secondary"
        disabled={busy}
        accessibilityState={{ expanded: open, disabled: busy }}
        onPress={() => setOpen(!open)}
      />
      {open && plates.setup ? (
        <>
          <PlateAnswer
            answer={answerFor(weight, plates.setup)}
            unit={unit}
            busy={busy}
            apply={apply}
          />
          <Button
            label={editing ? 'Close bar and plates' : 'Change bar and plates'}
            variant="secondary"
            onPress={() => setEditing(!editing)}
          />
          {editing ? (
            <PlateSetupForm
              key={JSON.stringify(plates.setup)}
              setup={plates.setup}
              save={async (setup) => {
                await plates.save(setup);
                setEditing(false);
              }}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

type Answer = { problem: string } | { result: ReturnType<typeof loadPlates>; bar: number };
function answerFor(weight: string, setup: Parameters<typeof loadPlates>[1]): Answer {
  const text = weight.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(text)) return { problem: 'Enter a weight to see the plates.' };
  try {
    return { result: loadPlates(Number(text), setup), bar: setup.bar };
  } catch (e) {
    return { problem: e instanceof Error ? e.message : 'Could not work out the plates.' };
  }
}

function PlateAnswer({
  answer,
  unit,
  busy,
  apply,
}: {
  answer: Answer;
  unit: PlateUnit;
  busy: boolean;
  apply: (weight: string) => void;
}) {
  if ('problem' in answer) return <AppText color="text2">{answer.problem}</AppText>;
  const { result, bar } = answer;
  if (result.belowBar)
    return (
      <AppText color="caution">
        The empty bar is already {result.total} {unit}. Use a lighter bar or dumbbells.
      </AppText>
    );
  return (
    <>
      <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
        {describePlates(result, unit)}
      </AppText>
      <AppText color="text2">
        {result.total} {unit} with a {bar} {unit} bar
      </AppText>
      {result.shortfall > 0 ? (
        <>
          <AppText color="caution">
            Your plates cannot make this weight. {result.total} {unit} is the closest below it,{' '}
            {result.shortfall} {unit} lighter.
          </AppText>
          <Button
            label={`Use ${result.total} ${unit}`}
            variant="secondary"
            disabled={busy}
            onPress={() => apply(String(result.total))}
          />
        </>
      ) : null}
    </>
  );
}
