import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { EstimateFood } from '@/features/coach/EstimateFood';
import { EntryForm, type EntryDraft } from '@/features/nutrition/EntryForm';
import { getEntry } from '@/features/nutrition/foods';
import { MEALS, type EntryInput, type Meal, type MealEntry } from '@/features/nutrition/model';
import { useNutritionProfile, useUsualFoods } from '@/features/nutrition/useNutrition';
import { UsualFoodPicker } from '@/features/nutrition/UsualFoodPicker';
import { useWorkoutQuery } from '@/features/workouts/useWorkoutQuery';
import { formatDay, localDay } from '@/lib/dates';
import type { Database } from '@/lib/db/database';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

const asMeal = (value: string | undefined): Meal => MEALS.find((meal) => meal === value) ?? 'snack';

export default function MealEntryScreen() {
  const { id, date, meal } = useLocalSearchParams<{ id?: string; date?: string; meal?: string }>();
  return id ? (
    <EditEntry id={id} />
  ) : (
    <NewEntry date={date ?? localDay(new Date())} meal={asMeal(meal)} />
  );
}

function useSave() {
  const usual = useUsualFoods();
  return {
    usual,
    async save(entry: EntryInput, keepAsUsual: boolean, existing?: MealEntry) {
      const usualFoodId = keepAsUsual ? await usual.saveUsual(entry) : entry.usualFoodId;
      await usual.saveEntry({ ...entry, usualFoodId }, existing);
      router.back();
    },
  };
}

function NewEntry({ date, meal }: { date: string; meal: Meal }) {
  const { usual, save } = useSave();
  const { depth } = useNutritionProfile();
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [note, setNote] = useState('');
  const day = formatDay(date, localDay(new Date()));
  if (draft)
    return (
      <Screen title={draft.food?.name || 'New food'} eyebrow={day}>
        {draft.source === 'estimate' ? (
          <AppText color="text2">
            This is an estimate by the coach, so check the numbers. {note}
          </AppText>
        ) : null}
        <EntryForm start={draft} date={date} depth={depth} isNew save={save} />
        <Button
          label="Choose a different food"
          variant="secondary"
          onPress={() => setDraft(null)}
        />
      </Screen>
    );
  return (
    <Screen title="Add food" eyebrow={day}>
      <Button
        label="New food"
        onPress={() =>
          setDraft({ meal, quantity: 1, food: null, usualFoodId: null, source: 'manual' })
        }
      />
      <EstimateFood
        choose={(food, explanation) => {
          setNote(explanation);
          setDraft({ meal, quantity: 1, food, usualFoodId: null, source: 'estimate' });
        }}
      />
      {usual.error ? <AppText color="caution">{usual.error}</AppText> : null}
      {usual.data ? (
        <UsualFoodPicker
          foods={usual.data}
          choose={(food) =>
            setDraft({ meal, quantity: 1, food, usualFoodId: food.id, source: 'usual' })
          }
        />
      ) : null}
    </Screen>
  );
}

function EditEntry({ id }: { id: string }) {
  const { usual, save } = useSave();
  const { depth } = useNutritionProfile();
  const load = useCallback((db: Database, user: string) => getEntry(db, user, id), [id]);
  const { data: entry, loaded, error } = useWorkoutQuery(`meal-entry:${id}`, load);
  if (error) return <EmptyState icon="warning-outline" title="Could not open" message={error} />;
  if (!loaded) return <Screen>{null}</Screen>;
  if (!entry)
    return (
      <Screen>
        <EmptyState
          icon="restaurant-outline"
          title="No longer here"
          message="This food was deleted, maybe on another phone."
        />
      </Screen>
    );
  return (
    <Screen title={entry.name} eyebrow={formatDay(entry.date, localDay(new Date()))}>
      <EntryForm
        key={entry.id}
        start={{
          meal: entry.meal,
          quantity: entry.quantity,
          food: entry,
          usualFoodId: entry.usualFoodId,
          source: entry.source,
        }}
        date={entry.date}
        depth={depth}
        isNew={false}
        save={(next) => save(next, false, entry)}
        remove={async () => {
          await usual.deleteEntry(entry.id);
          router.back();
        }}
      />
    </Screen>
  );
}
