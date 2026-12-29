import { asc, eq } from 'drizzle-orm';
import { getOwnProfile } from '../community/service.js';
import type { Db } from '../db/client.js';
import { coachUsage, follows, media, shareLikes, shares } from '../db/schema.js';
import { COLLECTION_NAMES } from '../sync/collections.js';
import { readCollection } from '../sync/service.js';
import { getMe } from './service.js';

export const EXPORT_VERSION = 1;

// Everything ProFit holds about one person, in one readable JSON document. Photos are listed by id;
// the app saves the files beside it. Sign-in tokens are left out: they are keys, not records.
export async function exportAccount(db: Db, userId: string, now: Date) {
  const { user, profile } = await getMe(db, userId);
  const records: Record<string, unknown[]> = {};
  for (const name of COLLECTION_NAMES) records[name] = await readCollection(db, userId, name);
  return {
    app: 'ProFit',
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    user,
    profile,
    records,
    community: {
      profile: await getOwnProfile(db, userId),
      shares: await db
        .select({
          id: shares.id,
          kind: shares.kind,
          title: shares.title,
          note: shares.note,
          content: shares.content,
          createdAt: shares.createdAt,
        })
        .from(shares)
        .where(eq(shares.authorId, userId))
        .orderBy(asc(shares.createdAt)),
      likedShares: await db
        .select({ shareId: shareLikes.shareId })
        .from(shareLikes)
        .where(eq(shareLikes.userId, userId)),
      following: await db
        .select({ personId: follows.followedId })
        .from(follows)
        .where(eq(follows.followerId, userId)),
    },
    coachRequests: await db
      .select({ day: coachUsage.day, requests: coachUsage.requests })
      .from(coachUsage)
      .where(eq(coachUsage.userId, userId))
      .orderBy(asc(coachUsage.day)),
    photos: await db
      .select({ id: media.id, contentType: media.contentType, addedAt: media.createdAt })
      .from(media)
      .where(eq(media.userId, userId))
      .orderBy(asc(media.createdAt)),
  };
}
