import type { Database } from '../../lib/db/database';
import { saveCustomExercise } from '../exercises/customExercises';
import { saveDay, savePlan, savePlanExercise } from '../plans/plans';
import { fromBundle, type Bundle } from './bundle';

// Saves a shared plan as the user's own, in one go. Every row gets a new id, so nothing links back
// to the share: the author can edit or delete it and this copy stays the same.
export async function copyShare(
  db: Database,
  userId: string,
  share: { title: string; content: Bundle },
  photoIds: readonly (string | null)[],
  now: Date,
): Promise<string> {
  const { content } = share;
  return db.transaction(async (tx) => {
    const scoped: Database = { ...tx, transaction: (action) => action(tx) };
    const customIds: string[] = [];
    for (const [index, exercise] of content.customExercises.entries())
      customIds.push(
        await saveCustomExercise(
          tx,
          userId,
          {
            name: exercise.name,
            category: exercise.category,
            equipment: exercise.equipment,
            primary: exercise.primaryMuscles,
            secondary: exercise.secondaryMuscles,
            tracking: exercise.tracking,
            instructions: exercise.instructions ?? '',
            photoId: photoIds[index] ?? null,
          },
          now,
        ),
      );
    const planId = await savePlan(
      scoped,
      userId,
      { name: share.title, shape: content.shape, difficulty: content.difficulty, active: false },
      now,
    );
    for (const { input, exercises } of fromBundle(content, customIds).days) {
      const dayId = await saveDay(scoped, userId, { ...input, planId }, now);
      for (const exercise of exercises)
        await savePlanExercise(scoped, userId, { ...exercise, dayId }, now);
    }
    return planId;
  });
}
