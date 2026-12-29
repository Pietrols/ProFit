import { useState } from 'react';
import { FoodFields } from '@/features/nutrition/FoodFields';
import { EMPTY_FOOD, foodForm, readFood } from '@/features/nutrition/foodForm';
import { validateFood, type FoodInput, type UsualFood } from '@/features/nutrition/model';
import { useNutritionProfile, useUsualFoods } from '@/features/nutrition/useNutrition';
import { UsualFoodPicker } from '@/features/nutrition/UsualFoodPicker';
import type { NutritionDepth } from '@/features/profile/types';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

export default function UsualFoodsScreen() {
  const usual = useUsualFoods();
  const { depth } = useNutritionProfile();
  const [editing, setEditing] = useState<UsualFood | 'new' | null>(null);
  const close = () => setEditing(null);
  return (
    <Screen title="Usual foods">
      {editing ? (
        <UsualFoodEditor
          key={editing === 'new' ? 'new' : editing.id}
          food={editing === 'new' ? null : editing}
          depth={depth}
          close={close}
          save={async (food) => {
            await usual.saveUsual(food, editing === 'new' ? undefined : editing.id);
            close();
          }}
          remove={async () => {
            if (editing !== 'new') await usual.deleteUsual(editing.id);
            close();
          }}
        />
      ) : (
        <Button label="New usual food" onPress={() => setEditing('new')} />
      )}
      {usual.error ? <AppText color="caution">{usual.error}</AppText> : null}
      {usual.data && !editing ? <UsualFoodPicker foods={usual.data} choose={setEditing} /> : null}
    </Screen>
  );
}

function UsualFoodEditor({
  food,
  depth,
  save,
  remove,
  close,
}: {
  food: UsualFood | null;
  depth: NutritionDepth;
  save: (food: FoodInput) => Promise<void>;
  remove: () => Promise<void>;
  close: () => void;
}) {
  const [form, setForm] = useState(() => (food ? foodForm(food) : EMPTY_FOOD));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this food.');
      setBusy(false);
    }
  }
  function submit() {
    const next = readFood(form, food ?? undefined);
    const problem = validateFood(next);
    if (problem) setError(problem);
    else void run(() => save(next));
  }
  return (
    <Card>
      <FoodFields form={form} change={setForm} depth={depth} busy={busy} />
      <AppText variant="caption" color="text2">
        Changes apply from now on. Days you already logged stay as they were.
      </AppText>
      {error ? <AppText color="caution">{error}</AppText> : null}
      <Button label="Save food" disabled={busy} onPress={submit} />
      {food ? (
        <Button
          label="Delete usual food"
          variant="secondary"
          disabled={busy}
          onPress={() => void run(remove)}
        />
      ) : null}
      <Button label="Cancel" variant="secondary" disabled={busy} onPress={close} />
    </Card>
  );
}
