import { useState } from 'react';
import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { DEFAULT_SETUP, validatePlateSetup, type PlateSetup } from './plates';

const read = (text: string) => {
  const value = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : Number.NaN;
};

export function PlateSetupForm({
  setup,
  save,
}: {
  setup: PlateSetup;
  save: (setup: PlateSetup) => Promise<void>;
}) {
  const { space } = useAppTheme();
  const [bar, setBar] = useState(String(setup.bar));
  const [collars, setCollars] = useState(String(setup.collars));
  const [rows, setRows] = useState(
    setup.plates.map((plate) => ({ size: String(plate.size), pairs: String(plate.pairs) })),
  );
  const [error, setError] = useState<string | null>(null);
  const change = (index: number, patch: Partial<(typeof rows)[number]>) =>
    setRows((previous) => previous.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  async function submit(next: PlateSetup) {
    const problem = validatePlateSetup(next);
    if (problem) {
      setError(problem);
      return;
    }
    try {
      await save(next);
    } catch {
      setError('Could not save the plates on this phone.');
    }
  }
  return (
    <View style={{ gap: space.md }}>
      <TextField
        label={`Bar weight (${setup.unit})`}
        value={bar}
        keyboardType="decimal-pad"
        onChangeText={setBar}
      />
      <TextField
        label={`Both collars together (${setup.unit})`}
        value={collars}
        keyboardType="decimal-pad"
        onChangeText={setCollars}
      />
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <TextField
              label={`Plate ${index + 1} (${setup.unit})`}
              value={row.size}
              keyboardType="decimal-pad"
              onChangeText={(size) => change(index, { size })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label={`Pairs of plate ${index + 1}`}
              value={row.pairs}
              keyboardType="number-pad"
              onChangeText={(pairs) => change(index, { pairs })}
            />
          </View>
        </View>
      ))}
      <Button
        label="Add a plate size"
        variant="secondary"
        disabled={rows.length >= 12}
        onPress={() => setRows((previous) => [...previous, { size: '', pairs: '1' }])}
      />
      {error ? <AppText color="caution">{error}</AppText> : null}
      <Button
        label="Save bar and plates"
        onPress={() =>
          void submit({
            unit: setup.unit,
            bar: read(bar),
            collars: read(collars || '0'),
            plates: rows
              .filter((row) => row.size.trim())
              .map((row) => ({ size: read(row.size), pairs: read(row.pairs || '0') })),
          })
        }
      />
      <Button
        label="Use the standard set"
        variant="secondary"
        onPress={() => void submit(DEFAULT_SETUP[setup.unit])}
      />
    </View>
  );
}
