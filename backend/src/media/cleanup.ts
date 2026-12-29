import { readdir, rm, rmdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { communityProfiles, customExercises, media, shareMedia } from '../db/schema.js';

const DAY_MS = 24 * 60 * 60_000;
// A photo reaches the server before the record that uses it, and a phone can be offline in between.
const UNUSED_AFTER_DAYS = 30;
// Young files may belong to an upload that is still running.
const STRAY_AFTER_DAYS = 1;

export type CleanupResult = { rows: number; files: number };

// Removes photos nothing uses any more, then files no row points at: replaced versions, half-written
// uploads and folders of deleted accounts. Running it twice does nothing the second time.
export async function cleanMedia(db: Db, root: string, now: Date): Promise<CleanupResult> {
  const unusedBefore = new Date(now.getTime() - UNUSED_AFTER_DAYS * DAY_MS);
  const removed = await db
    .delete(media)
    .where(
      and(
        lt(media.createdAt, unusedBefore),
        sql`NOT EXISTS (SELECT 1 FROM ${customExercises} WHERE ${customExercises.photoId} = ${media.id} AND ${customExercises.deletedAt} IS NULL)`,
        sql`NOT EXISTS (SELECT 1 FROM ${communityProfiles} WHERE ${communityProfiles.photoId} = ${media.id})`,
        sql`NOT EXISTS (SELECT 1 FROM ${shareMedia} WHERE ${shareMedia.mediaId} = ${media.id})`,
      ),
    )
    .returning({ id: media.id });

  const strayBefore = now.getTime() - STRAY_AFTER_DAYS * DAY_MS;
  let files = 0;
  for (const owner of await foldersIn(root)) {
    // Files first, rows second: a photo saved in between is then known and never removed.
    const names = await readdir(join(root, owner));
    const known = await knownFiles(db, owner);
    for (const name of names) {
      const path = join(root, owner, name);
      if (known.has(name) || (await stat(path)).mtimeMs > strayBefore) continue;
      await rm(path, { force: true });
      files += 1;
    }
    await rmdir(join(root, owner)).catch(() => undefined); // Only works when it is empty.
  }
  return { rows: removed.length, files };
}

const isUuid = (name: string) => /^[0-9a-f-]{36}$/.test(name);

async function foldersIn(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isDirectory() && isUuid(entry.name)).map((e) => e.name);
}

async function knownFiles(db: Db, owner: string): Promise<Set<string>> {
  const rows = await db
    .select({ id: media.id, revision: media.fileRevision })
    .from(media)
    .where(eq(media.userId, owner));
  return new Set(rows.map(({ id, revision }) => (revision ? `${id}.${revision}` : id)));
}
