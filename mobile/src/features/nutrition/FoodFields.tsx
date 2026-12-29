import { useState } from 'react';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import type { NutritionDepth } from '../profile/types';
import type { FoodForm } from './foodForm';
import { NUTRIENTS, nutrientsFor } from './model';

// The boxes for one serving of a food. Extra nutrients stay folded unless the user wants them.
export function FoodFields({
  form,
  change,
  depth,
  busy,
}: {
  form: FoodForm;
  change: (form: FoodForm) => void;
  depth: NutritionDepth;
  busy: boolean;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? NUTRIENTS : nutrientsFor(depth);
  return (
    <>
      <TextField
        label="Food"
        value={form.name}
        maxLength={80}
        editable={!busy}
        onChangeText={(name) => change({ ...form, name })}
      />
      <TextField
        label="One serving is"
        hint="For example 1 plate, 2 lumps or 100 g."
        value={form.serving}
        maxLength={40}
        editable={!busy}
        onChangeText={(serving) => change({ ...form, serving })}
      />
      {shown.map(({ key, label, unit }) => (
        <TextField
          key={key}
          label={`${label} per serving (${unit})${key === 'kcal' ? '' : ', optional'}`}
          value={form[key]}
          keyboardType="decimal-pad"
          editable={!busy}
          onChangeText={(text) => change({ ...form, [key]: text })}
        />
      ))}
      {!all && shown.length < NUTRIENTS.length ? (
        <Button label="More nutrients" variant="secondary" onPress={() => setAll(true)} />
      ) : null}
    </>
  );
}
