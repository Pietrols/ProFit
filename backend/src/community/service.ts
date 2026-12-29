import { and, count, desc, eq, gte, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  blocks,
  communityProfiles,
  follows,
  media,
  profiles,
  shareLikes,
  shareMedia,
  shares,
  users,
} from '../db/schema.js';
import { AppError, badRequest, notFound } from '../lib/errors.js';
import type { Bundle, FeedQuery, ProfileInput, ShareInput } from './schemas.js';

// Every read goes through `visibleTo`, so a private person's profile, shares and photos disappear
// together. "Not found" is the answer for private things too: saying "private" would confirm them.

export const FEED_PAGE = 20;
const SHARES_PER_DAY = 20;

const notBlocked = (viewer: string): SQL =>
  sql`NOT EXISTS (SELECT 1 FROM ${blocks} WHERE (${blocks.blockerId} = ${viewer} AND ${blocks.blockedId} = ${communityProfiles.userId}) OR (${blocks.blockerId} = ${communityProfiles.userId} AND ${blocks.blockedId} = ${viewer}))`;
const shownTo = (viewer: string): SQL =>
  and(
    eq(communityProfiles.isPublic, true),
    isNull(communityProfiles.removedAt),
    notBlocked(viewer),
  )!;
const visibleTo = (viewer: string): SQL =>
  or(shownTo(viewer), eq(communityProfiles.userId, viewer))!;

const EMPTY_PROFILE = {
  isPublic: false,
  showGoal: false,
  bio: '',
  photoId: null,
  rulesAccepted: false,
};

export async function getOwnProfile(db: Db, userId: string) {
  const [row] = await db
    .select({
      isPublic: communityProfiles.isPublic,
      showGoal: communityProfiles.showGoal,
      bio: communityProfiles.bio,
      photoId: communityProfiles.photoId,
      rulesAccepted: sql<boolean>`${communityProfiles.rulesAcceptedAt} IS NOT NULL`,
    })
    .from(communityProfiles)
    .where(eq(communityProfiles.userId, userId));
  return row ?? EMPTY_PROFILE;
}

export async function saveOwnProfile(db: Db, userId: string, input: ProfileInput, now: Date) {
  const { rulesAccepted, ...fields } = input;
  if (fields.photoId) await requireOwnMedia(db, userId, [fields.photoId]);
  const [current] = await db
    .select({ at: communityProfiles.rulesAcceptedAt, removedAt: communityProfiles.removedAt })
    .from(communityProfiles)
    .where(eq(communityProfiles.userId, userId));
  if (fields.isPublic && current?.removedAt)
    throw new AppError(403, 'PROFILE_REMOVED', 'This profile broke the community rules.');
  // The first agreement is the one that counts, so its date is never moved.
  const values = {
    ...fields,
    rulesAcceptedAt: current?.at ?? (rulesAccepted ? now : null),
    updatedAt: now,
  };
  await db
    .insert(communityProfiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: communityProfiles.userId, set: values });
  return getOwnProfile(db, userId);
}

async function requireOwnMedia(db: Db, userId: string, ids: string[]) {
  const wanted = [...new Set(ids)];
  if (!wanted.length) return;
  const owned = await db
    .select({ id: media.id })
    .from(media)
    .where(and(inArray(media.id, wanted), eq(media.userId, userId)));
  if (owned.length !== wanted.length)
    throw badRequest('Wait for your photos to finish uploading, then try again.');
}

const likeCount = sql<number>`(SELECT COUNT(*)::int FROM ${shareLikes} WHERE ${shareLikes.shareId} = ${shares.id})`;
const likedBy = (viewer: string) =>
  sql<boolean>`EXISTS (SELECT 1 FROM ${shareLikes} WHERE ${shareLikes.shareId} = ${shares.id} AND ${shareLikes.userId} = ${viewer})`;

function shareRows(db: Db, viewer: string) {
  return db
    .select({
      share: shares,
      author: {
        id: users.id,
        name: users.displayName,
        avatarUrl: users.avatarUrl,
        photoId: communityProfiles.photoId,
      },
      likes: likeCount,
      liked: likedBy(viewer),
    })
    .from(shares)
    .innerJoin(users, eq(users.id, shares.authorId))
    .innerJoin(communityProfiles, eq(communityProfiles.userId, shares.authorId))
    .$dynamic();
}
type ShareRow = Awaited<ReturnType<typeof shareRows>>[number];

function shareCard({ share, author, likes, liked }: ShareRow, viewer: string) {
  const { days } = share.content as Bundle;
  return {
    id: share.id,
    kind: share.kind,
    title: share.title,
    note: share.note,
    createdAt: share.createdAt.toISOString(),
    author,
    likes,
    liked,
    mine: author.id === viewer,
    days: days.length,
    exercises: days.reduce((total, day) => total + day.exercises.length, 0),
  };
}

export async function getFeed(db: Db, viewer: string, query: FeedQuery) {
  const where: (SQL | undefined)[] = [visibleTo(viewer)];
  if (query.kind) where.push(eq(shares.kind, query.kind));
  if (query.scope === 'following')
    where.push(
      sql`EXISTS (SELECT 1 FROM ${follows} WHERE ${follows.followerId} = ${viewer} AND ${follows.followedId} = ${shares.authorId})`,
    );
  if (query.q) {
    const text = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
    where.push(or(ilike(shares.title, text), ilike(users.displayName, text)));
  }
  if (query.cursor) {
    const [at, id] = query.cursor.split('_') as [string, string];
    where.push(sql`(${shares.createdAt}, ${shares.id}) < (${at}::timestamptz, ${id}::uuid)`);
  }
  const rows = await shareRows(db, viewer)
    .where(and(...where))
    .orderBy(desc(shares.createdAt), desc(shares.id))
    .limit(FEED_PAGE + 1);
  const items = rows.slice(0, FEED_PAGE).map((row) => shareCard(row, viewer));
  const last = items.at(-1);
  return { items, next: rows.length > FEED_PAGE && last ? `${last.createdAt}_${last.id}` : null };
}

export async function getShare(db: Db, viewer: string, id: string) {
  const [row] = await shareRows(db, viewer).where(and(eq(shares.id, id), visibleTo(viewer)));
  if (!row) throw notFound('This is no longer shared.');
  return { ...shareCard(row, viewer), content: row.share.content as Bundle };
}

export async function createShare(db: Db, authorId: string, input: ShareInput, now: Date) {
  const { isPublic } = await getOwnProfile(db, authorId);
  if (!isPublic)
    throw new AppError(403, 'PROFILE_PRIVATE', 'Make your profile public before sharing.');
  const photos = input.content.customExercises.flatMap(({ photoId }) => photoId ?? []);
  await requireOwnMedia(db, authorId, photos);
  await db.transaction(async (tx) => {
    // One share at a time per person, so the daily limit cannot be raced past.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`share:${authorId}`}, 0))`,
    );
    const [existing] = await tx
      .select({ authorId: shares.authorId })
      .from(shares)
      .where(eq(shares.id, input.id));
    if (existing?.authorId === authorId) return; // A retry after a lost reply.
    if (existing) throw badRequest('Try sharing again.');
    const since = new Date(now.getTime() - 24 * 60 * 60_000);
    const [recent] = await tx
      .select({ total: count() })
      .from(shares)
      .where(and(eq(shares.authorId, authorId), gte(shares.createdAt, since)));
    if (recent!.total >= SHARES_PER_DAY)
      throw new AppError(429, 'SHARE_LIMIT', 'That is a lot of sharing. Try again tomorrow.');
    await tx.insert(shares).values({ ...input, authorId, createdAt: now });
    if (photos.length)
      await tx
        .insert(shareMedia)
        .values([...new Set(photos)].map((mediaId) => ({ shareId: input.id, mediaId })));
  });
  return getShare(db, authorId, input.id);
}

export async function deleteShare(db: Db, authorId: string, id: string) {
  const removed = await db
    .delete(shares)
    .where(and(eq(shares.id, id), eq(shares.authorId, authorId)))
    .returning({ id: shares.id });
  if (!removed.length) throw notFound('This is no longer shared.');
}

export async function setLike(db: Db, viewer: string, shareId: string, on: boolean) {
  await getShare(db, viewer, shareId);
  if (on) await db.insert(shareLikes).values({ shareId, userId: viewer }).onConflictDoNothing();
  else
    await db
      .delete(shareLikes)
      .where(and(eq(shareLikes.shareId, shareId), eq(shareLikes.userId, viewer)));
  const { likes, liked } = await getShare(db, viewer, shareId);
  return { likes, liked };
}

export async function getPerson(db: Db, viewer: string, personId: string) {
  const [row] = await db
    .select({
      id: users.id,
      name: users.displayName,
      avatarUrl: users.avatarUrl,
      photoId: communityProfiles.photoId,
      bio: communityProfiles.bio,
      showGoal: communityProfiles.showGoal,
      goal: profiles.goal,
      followers: sql<number>`(SELECT COUNT(*)::int FROM ${follows} WHERE ${follows.followedId} = ${users.id})`,
      following: sql<boolean>`EXISTS (SELECT 1 FROM ${follows} WHERE ${follows.followedId} = ${users.id} AND ${follows.followerId} = ${viewer})`,
    })
    .from(users)
    .innerJoin(communityProfiles, eq(communityProfiles.userId, users.id))
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(users.id, personId), visibleTo(viewer)));
  if (!row) throw notFound('This profile is not public.');
  const { showGoal, goal, ...person } = row;
  const rows = await shareRows(db, viewer)
    .where(eq(shares.authorId, personId))
    .orderBy(desc(shares.createdAt), desc(shares.id))
    .limit(50);
  return {
    person: { ...person, goal: showGoal ? goal : null, mine: personId === viewer },
    shares: rows.map((item) => shareCard(item, viewer)),
  };
}

export async function setFollow(db: Db, viewer: string, personId: string, on: boolean) {
  if (personId === viewer) throw badRequest('You cannot follow yourself.');
  if (on) {
    await getPerson(db, viewer, personId);
    await db
      .insert(follows)
      .values({ followerId: viewer, followedId: personId })
      .onConflictDoNothing();
    return { following: true };
  }
  // Unfollowing always works, also when the person has gone private.
  await db
    .delete(follows)
    .where(and(eq(follows.followerId, viewer), eq(follows.followedId, personId)));
  return { following: false };
}

// Whether someone else may read a photo: it is a public profile picture, or part of a share whose
// author is public. Both checks require the photo to belong to that same person.
export async function isPublicMedia(db: Db, viewer: string, mediaId: string): Promise<boolean> {
  const [profile] = await db
    .select({ id: media.id })
    .from(media)
    .innerJoin(communityProfiles, eq(communityProfiles.userId, media.userId))
    .leftJoin(shareMedia, eq(shareMedia.mediaId, media.id))
    .where(
      and(
        eq(media.id, mediaId),
        shownTo(viewer),
        or(eq(communityProfiles.photoId, media.id), sql`${shareMedia.shareId} IS NOT NULL`),
      ),
    )
    .limit(1);
  return !!profile;
}
