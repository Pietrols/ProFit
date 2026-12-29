import type { Database } from '../../lib/db/database';

// Removes everything one account left on this phone, after the server has deleted it.

type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  keys(): Promise<string[]>;
};
type Files = { remove(path: string): void } | null;
type Phone = { db: Database; store: Store; files: Files };

const LEAVING_KEY = 'profit.leaving';

// Written down first, so that closing the app halfway only delays the clean-up to the next start.
export async function removeLocalAccount(phone: Phone, userId: string): Promise<void> {
  await phone.store.setItem(LEAVING_KEY, userId);
  await finishLeaving(phone);
}

export async function finishLeaving({ db, store, files }: Phone): Promise<void> {
  const userId = await store.getItem(LEAVING_KEY);
  if (!userId) return;
  const photos = await db.all<{ local_path: string | null }>(
    'SELECT local_path FROM media WHERE user_id = ?',
    [userId],
  );
  for (const { local_path: path } of photos) if (path) files?.remove(path);
  await db.transaction(async (tx) => {
    const tables = await tx.all<{ name: string }>(
      `SELECT m.name FROM sqlite_master m
       WHERE m.type = 'table' AND EXISTS (SELECT 1 FROM pragma_table_info(m.name) WHERE name = 'user_id')`,
    );
    // Triggers note deleted workouts in another table, so go round until nothing is left.
    let removed: number;
    do {
      removed = 0;
      for (const { name } of tables)
        removed += (await tx.run(`DELETE FROM "${name}" WHERE user_id = ?`, [userId])).changes;
    } while (removed > 0);
  });
  // Settings, chats and timers are filed under keys that hold the user's id.
  for (const key of await store.keys()) if (key.includes(userId)) await store.removeItem(key);
  await store.removeItem(LEAVING_KEY);
}
