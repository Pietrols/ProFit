import { and, asc, count, eq, gte, isNull, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  blocks,
  communityProfiles,
  follows,
  reports,
  shares,
  users,
  type REPORT_REASONS,
} from '../db/schema.js';
import { AppError, badRequest, notFound } from '../lib/errors.js';
import type { ReportInput } from './schemas.js';
import { getPerson, getShare } from './service.js';

// Reporting and blocking for users, and the few actions a moderator needs (scripts/moderate.ts).

const REPORTS_PER_DAY = 20;

export async function setBlock(db: Db, viewer: string, personId: string, on: boolean) {
  if (personId === viewer) throw badRequest('You cannot block yourself.');
  if (!on) {
    await db
      .delete(blocks)
      .where(and(eq(blocks.blockerId, viewer), eq(blocks.blockedId, personId)));
    return;
  }
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, personId));
  if (!person) throw notFound('This person is no longer here.');
  await db.transaction(async (tx) => {
    await tx
      .insert(blocks)
      .values({ blockerId: viewer, blockedId: personId })
      .onConflictDoNothing();
    await tx
      .delete(follows)
      .where(
        or(
          and(eq(follows.followerId, viewer), eq(follows.followedId, personId)),
          and(eq(follows.followerId, personId), eq(follows.followedId, viewer)),
        ),
      );
  });
}

// Only the people this user blocked. Being blocked by someone is never revealed.
export const listBlocked = (db: Db, viewer: string) =>
  db
    .select({ id: users.id, name: users.displayName })
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, viewer))
    .orderBy(asc(users.displayName));

// What was reported, as it reads now. Only something the reporter can see can be reported.
async function subjectOf(db: Db, viewer: string, input: ReportInput) {
  if (input.kind === 'coach') return { excerpt: input.text, shareId: null, personId: null };
  if (input.kind === 'share') {
    const { id, title, note, author } = await getShare(db, viewer, input.targetId);
    return { excerpt: [title, note].join('\n').trim(), shareId: id, personId: author.id };
  }
  const { person } = await getPerson(db, viewer, input.targetId);
  return { excerpt: [person.name, person.bio].join('\n'), shareId: null, personId: person.id };
}

export async function report(db: Db, reporterId: string, input: ReportInput, now: Date) {
  const subject = await subjectOf(db, reporterId, input);
  if (subject.personId === reporterId) throw badRequest('This is yours. You can delete it.');
  const since = new Date(now.getTime() - 24 * 60 * 60_000);
  const [recent] = await db
    .select({ total: count() })
    .from(reports)
    .where(and(eq(reports.reporterId, reporterId), gte(reports.createdAt, since)));
  if (recent!.total >= REPORTS_PER_DAY)
    throw new AppError(429, 'REPORT_LIMIT', 'Thank you, that is enough for today.');
  const { id, kind, reason, note } = input;
  await db
    .insert(reports)
    .values({ id, reporterId, kind, reason, note, ...subject, createdAt: now })
    .onConflictDoNothing();
}

export type OpenReport = {
  id: string;
  kind: string;
  reason: (typeof REPORT_REASONS)[number];
  note: string;
  excerpt: string;
  shareId: string | null;
  personId: string | null;
  createdAt: Date;
};

export const openReports = (db: Db): Promise<OpenReport[]> =>
  db
    .select({
      id: reports.id,
      kind: reports.kind,
      reason: reports.reason,
      note: reports.note,
      excerpt: reports.excerpt,
      shareId: reports.shareId,
      personId: reports.personId,
      createdAt: reports.createdAt,
    })
    .from(reports)
    .where(isNull(reports.closedAt))
    .orderBy(asc(reports.createdAt));

export type Verdict = 'close' | 'remove-share' | 'remove-person';

// Acts on a report and closes it, with every other open report about the same thing.
export async function resolveReport(db: Db, reportId: string, verdict: Verdict, now: Date) {
  const [found] = await db.select().from(reports).where(eq(reports.id, reportId));
  if (!found) throw notFound('There is no such report.');
  const { shareId, personId } = found;
  if (verdict === 'remove-share' && !shareId) throw badRequest('This report is not about a share.');
  if (verdict === 'remove-person' && !personId)
    throw badRequest('This report is not about a person.');
  await db.transaction(async (tx) => {
    const same =
      verdict === 'close'
        ? eq(reports.id, reportId)
        : verdict === 'remove-share'
          ? eq(reports.shareId, shareId!)
          : eq(reports.personId, personId!);
    await tx
      .update(reports)
      .set({ closedAt: now })
      .where(and(same, isNull(reports.closedAt)));
    if (verdict === 'remove-share') await tx.delete(shares).where(eq(shares.id, shareId!));
    if (verdict === 'remove-person')
      await tx
        .update(communityProfiles)
        .set({ isPublic: false, removedAt: now, updatedAt: now })
        .where(eq(communityProfiles.userId, personId!));
  });
}
