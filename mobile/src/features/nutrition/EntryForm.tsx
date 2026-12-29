import { useState } from 'react';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CheckRow } from '@/ui/CheckRow';
import { ChipGroup } from '@/ui/ChipGroup';
import { TextField } from '@/ui/TextField';
import type { NutritionDepth } from '../profile/types';
import { FoodFields } from './FoodFields';
import { EMPTY_FOOD, foodForm, readFood, readNumber } from './foodForm';
import {
  MEAL_LABELS,
  MEALS,
  validateEntry,
  type EntryInput,
  type FoodInput,
  type FoodSource,
  type Meal,
} from './model';
import { showAmount } from './totals';

const AMOUNTS = [0.5, 1, 1.5, 2, 3];

export type EntryDraft = {
  meal: Meal;
  quantity: number;
  food: FoodInput | null; // null starts a new food from empty boxes.
  usualFoodId: string | null;
  source: FoodSource;
};

export function EntryForm({
  start,
  date,
  depth,
  isNew,
  save,
  remove,
}: {
  start: EntryDraft;
  date: string;
  depth: NutritionDepth;
  isNew: boolean;
  save: (entry: EntryInput, keepAsUsual: boolean) => Promise<void>;
  remove?: () => Promise<void>;
}) {
  const [form, setForm] = useState(() => (start.food ? foodForm(start.food) : EMPTY_FOOD));
  const [meal, setMeal] = useState(start.meal);
  const [amount, setAmount] = useState(showAmount(start.quantity));
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quantity = readNumber(amount);
  const kcal = readNumber(form.kcal) * quantity;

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
    const entry: EntryInput = {
      ...readFood(form, start.food ?? undefined),
      date,
      meal,
      quantity: amount === showAmount(start.quantity) ? start.quantity : quantity,
      usualFoodId: start.usualFoodId,
      source: start.source,
    };
    const problem = validateEntry(entry);
    if (problem) setError(problem);
    else void run(() => save(entry, keep));
  }
  return (
    <Card>
      <ChipGroup
        label="Meal"
        value={meal}
        clearable={false}
        disabled={busy}
        options={MEALS.map((value) => ({ value, label: MEAL_LABELS[value] }))}
        onChange={(value) => value && setMeal(value)}
      />
      <ChipGroup
        label="How much"
        value={AMOUNTS.includes(quantity) ? quantity : null}
        clearable={false}
        disabled={busy}
        options={AMOUNTS.map((value) => ({ value, label: `${value}x` }))}
        onChange={(value) => value && setAmount(String(value))}
      />
      <TextField
        label="Servings"
        value={amount}
        keyboardType="decimal-pad"
        editable={!busy}
        onChangeText={setAmount}
      />
      <FoodFields form={form} change={setForm} depth={depth} busy={busy} />
      {Number.isFinite(kcal) ? (
        <AppText variant="title" color="accent2" accessibilityLiveRegion="polite">
          {showAmount(kcal)} kcal
        </AppText>
      ) : null}
      {isNew && !start.usualFoodId ? (
        <CheckRow
          label="Keep in my usual foods"
          checked={keep}
          disabled={busy}
          onChange={setKeep}
        />
      ) : null}
      {error ? (
        <AppText color="caution" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <Button label={isNew ? 'Log food' : 'Save changes'} disabled={busy} onPress={submit} />
      {remove ? (
        <Button
          label="Delete from this day"
          variant="secondary"
          disabled={busy}
          onPress={() => void run(remove)}
        />
      ) : null}
    </Card>
  );
}
