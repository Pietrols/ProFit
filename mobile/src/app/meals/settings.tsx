import { useState } from 'react';
import { useAuthStore } from '@/features/auth/AuthProvider';
import { readNumber } from '@/features/nutrition/foodForm';
import { MINIMUM_CALORIES } from '@/features/nutrition/targets';
import { useNutritionDay, useNutritionProfile } from '@/features/nutrition/useNutrition';
import type { NutritionDepth, ProfilePatch } from '@/features/profile/types';
import { localDay } from '@/lib/dates';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { OptionCard } from '@/ui/OptionCard';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

const DEPTHS: { value: NutritionDepth; label: string; description: string }[] = [
  { value: 'simple', label: 'Simple', description: 'Calories only' },
  { value: 'standard', label: 'Standard', description: 'Calories, protein, carbs and fat' },
  { value: 'detailed', label: 'Detailed', description: 'Adds fibre, sodium and water' },
];
const MAXIMUM_CALORIES = 8000;

export default function FoodSettingsScreen() {
  const auth = useAuthStore();
  const { profile, depth, targetFor } = useNutritionProfile();
  const { data } = useNutritionDay(localDay(new Date()));
  const manual = profile?.calorieTarget ?? null;
  const [text, setText] = useState(manual === null ? '' : String(manual));
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  if (!profile)
    return (
      <Screen title="Food settings">
        <AppText color="text2">Your profile has not reached this phone yet.</AppText>
      </Screen>
    );
  const target = targetFor(data?.weightKg ?? null);

  async function save(patch: ProfilePatch, done: string) {
    try {
      await auth.updateProfile(patch);
      setMessage({ text: done, bad: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save.', bad: true });
    }
  }
  function saveTarget() {
    const kcal = Math.round(readNumber(text));
    if (!(kcal >= MINIMUM_CALORIES && kcal <= MAXIMUM_CALORIES)) {
      setMessage({
        text: `Enter ${MINIMUM_CALORIES} to ${MAXIMUM_CALORIES} kcal. Eating less than that every day needs a doctor or dietitian.`,
        bad: true,
      });
      return;
    }
    void save({ calorieTarget: kcal }, 'Your target is saved.');
  }
  return (
    <Screen title="Food settings">
      <AppText variant="title">How much to track</AppText>
      {DEPTHS.map((option) => (
        <OptionCard
          key={option.value}
          label={option.label}
          description={option.description}
          selected={option.value === depth}
          onPress={() => void save({ nutritionDepth: option.value }, `${option.label} it is.`)}
        />
      ))}
      {target?.kind === 'underage' ? (
        <Card>
          <AppText variant="title">Daily calories</AppText>
          <AppText color="text2">
            ProFit does not set calorie targets for anyone under 18. You can still log what you eat.
          </AppText>
        </Card>
      ) : (
        <Card>
          <AppText variant="title">Daily calories</AppText>
          {target?.kind === 'target' ? (
            <>
              <AppText variant="stat">{target.kcal} kcal</AppText>
              <AppText color="text2">{target.explanation}</AppText>
            </>
          ) : (
            <AppText color="text2">
              Add your birth year, height and weight and ProFit works one out.
            </AppText>
          )}
          <TextField
            label="Set your own (kcal)"
            value={text}
            keyboardType="number-pad"
            maxLength={5}
            onChangeText={setText}
          />
          <Button label="Use my number" disabled={!text.trim()} onPress={saveTarget} />
          {manual !== null ? (
            <Button
              label="Work it out for me"
              variant="secondary"
              onPress={() => {
                setText('');
                void save({ calorieTarget: null }, 'ProFit works out your target again.');
              }}
            />
          ) : null}
          <AppText variant="caption" color="text2">
            An estimate for healthy adults, not medical advice. If you are pregnant, have a health
            condition or a difficult history with food, ask a professional first.
          </AppText>
        </Card>
      )}
      {message ? (
        <AppText color={message.bad ? 'caution' : 'accent2'} accessibilityLiveRegion="polite">
          {message.text}
        </AppText>
      ) : null}
    </Screen>
  );
}
