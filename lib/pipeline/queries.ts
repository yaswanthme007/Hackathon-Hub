import { randomUUID } from 'node:crypto';
import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { listings, milestones, userListings, userMilestoneDone } from '@/lib/db/schema';
import { listingCols, type ListingView } from '@/lib/listings/columns';
import { deriveMilestones } from '@/lib/milestones/derive';
import { normalizeUrl } from '@/lib/listings/normalize';
import { isUuid, STAGES, type ChatLink, type ManualListingInput, type ManualListingPatch, type PipelinePatch } from './schemas';

export type Stage = (typeof STAGES)[number];
export type Result = 'ok' | 'not_found';

export type PipelineResponse = {
  items: Array<{
    listing: ListingView;
    /** The next date still ahead, from the organiser or added by hand. */
    next: { name: string; dueAt: string } | null;
    stage: Stage;
    notes: string | null;
    chatLinks: ChatLink[];
    muted: boolean;
    createdAt: string;
  }>;
  stats: Record<Stage, number> & { total: number };
};

export async function getPipeline(userId: string): Promise<PipelineResponse> {
  const rows = await db
    .select({ listing: listingCols, ul: userListings })
    .from(userListings)
    .innerJoin(listings, eq(listings.id, userListings.listingId))
    .where(eq(userListings.userId, userId))
    .orderBy(desc(userListings.createdAt));
  const ids = rows.map((r) => r.listing.id);
  const upcoming = ids.length
    ? await db.selectDistinctOn([milestones.listingId], { listingId: milestones.listingId, name: milestones.name, dueAt: milestones.dueAt })
        .from(milestones)
        .leftJoin(userMilestoneDone, and(eq(userMilestoneDone.milestoneId, milestones.id), eq(userMilestoneDone.userId, userId)))
        .where(and(inArray(milestones.listingId, ids), gt(milestones.dueAt, sql`now()`), isNull(userMilestoneDone.doneAt), or(isNull(milestones.userId), eq(milestones.userId, userId))))
        .orderBy(milestones.listingId, milestones.dueAt)
    : [];
  const nextOf = new Map(upcoming.map((m) => [m.listingId, { name: m.name, dueAt: m.dueAt.toISOString() }]));
  const stats = { saved: 0, applied: 0, shortlisted: 0, accepted: 0, rejected: 0, total: 0 };
  const items = rows.map(({ listing, ul }) => {
    stats[ul.stage] += 1;
    stats.total += 1;
    return {
      listing,
      next: nextOf.get(listing.id) ?? null,
      stage: ul.stage,
      notes: ul.notes,
      chatLinks: (ul.chatLinks ?? []) as ChatLink[],
      muted: ul.muted,
      createdAt: ul.createdAt.toISOString(),
    };
  });
  return { items, stats };
}

/** A listing is visible if it is scraped, or manual and created by this user. */
export async function isVisible(userId: string, listingId: string): Promise<boolean> {
  if (!isUuid(listingId)) return false;
  const rows = await db
    .select({ id: listings.id })
    .from(listings)
    .where(and(eq(listings.id, listingId), or(ne(listings.source, 'manual'), eq(listings.createdBy, userId))))
    .limit(1);
  return rows.length > 0;
}

export async function setStage(userId: string, listingId: string, stage: Stage): Promise<Result> {
  if (!(await isVisible(userId, listingId))) return 'not_found';
  await db
    .insert(userListings)
    .values({ userId, listingId, stage })
    .onConflictDoUpdate({ target: [userListings.userId, userListings.listingId], set: { stage, updatedAt: new Date() } });
  return 'ok';
}

export async function removeFromPipeline(userId: string, listingId: string): Promise<Result> {
  if (!isUuid(listingId)) return 'not_found';
  const rows = await db
    .delete(userListings)
    .where(and(eq(userListings.userId, userId), eq(userListings.listingId, listingId)))
    .returning({ id: userListings.listingId });
  return rows.length ? 'ok' : 'not_found';
}

export async function patchPipelineItem(userId: string, listingId: string, patch: PipelinePatch): Promise<Result> {
  if (!isUuid(listingId)) return 'not_found';
  const rows = await db
    .update(userListings)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(userListings.userId, userId), eq(userListings.listingId, listingId)))
    .returning({ id: userListings.listingId });
  return rows.length ? 'ok' : 'not_found';
}

function safeNormalize(u: string): string | null {
  try {
    return normalizeUrl(u);
  } catch {
    return null;
  }
}

const toDate = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : new Date(v));

export async function createManualListing(
  userId: string,
  input: ManualListingInput,
): Promise<{ listingId: string; linkedExisting: boolean }> {
  const stage = input.stage ?? 'applied';
  if (input.url) {
    const normalized = safeNormalize(input.url);
    if (normalized) {
      const [existing] = await db
        .select({ id: listings.id })
        .from(listings)
        .where(and(ne(listings.source, 'manual'), eq(listings.url, normalized)))
        .limit(1);
      if (existing) {
        await db
          .insert(userListings)
          .values({ userId, listingId: existing.id, stage })
          .onConflictDoUpdate({
            target: [userListings.userId, userListings.listingId],
            set: { stage, updatedAt: new Date() },
            // never downgrade a later stage (shortlisted/accepted/rejected)
            setWhere: inArray(userListings.stage, ['saved', 'applied']),
          });
        return { listingId: existing.id, linkedExisting: true };
      }
    }
  }
  const id = randomUUID();
  // without these a listing added by hand would never get a reminder
  const dates = deriveMilestones({ id, registrationDeadline: toDate(input.registrationDeadline) ?? null, endsAt: toDate(input.endsAt) ?? null });
  await db.batch([
    db.insert(listings).values({
      id,
      source: 'manual',
      externalId: randomUUID(),
      createdBy: userId,
      url: input.url ? input.url.trim() : `manual:${id}`,
      title: input.title,
      description: input.description ?? null,
      organizer: input.organizer ?? null,
      prizeText: input.prizeText ?? null,
      mode: input.mode ?? null,
      location: input.location ?? null,
      tags: input.tags ?? [],
      registrationDeadline: toDate(input.registrationDeadline) ?? null,
      startsAt: toDate(input.startsAt) ?? null,
      endsAt: toDate(input.endsAt) ?? null,
    }),
    db.insert(userListings).values({ userId, listingId: id, stage }),
    ...(dates.length ? [db.insert(milestones).values(dates)] : []),
  ]);
  return { listingId: id, linkedExisting: false };
}

export async function updateManualListing(userId: string, id: string, patch: ManualListingPatch): Promise<Result> {
  if (!isUuid(id)) return 'not_found';
  const { registrationDeadline, startsAt, endsAt, url, ...rest } = patch;
  const set: Record<string, unknown> = { ...rest, updatedAt: new Date() };
  if (url !== undefined) set.url = url.trim();
  if (registrationDeadline !== undefined) set.registrationDeadline = toDate(registrationDeadline);
  if (startsAt !== undefined) set.startsAt = toDate(startsAt);
  if (endsAt !== undefined) set.endsAt = toDate(endsAt);
  const rows = await db
    .update(listings)
    .set(set)
    .where(and(eq(listings.id, id), eq(listings.source, 'manual'), eq(listings.createdBy, userId)))
    .returning({ id: listings.id, registrationDeadline: listings.registrationDeadline, endsAt: listings.endsAt });
  if (!rows.length) return 'not_found';
  await syncManualDates(rows[0]);
  return 'ok';
}

/** Moves dates in place so ticks and sent reminders keep pointing at the same row. */
async function syncManualDates(l: { id: string; registrationDeadline: Date | null; endsAt: Date | null }) {
  const want = deriveMilestones(l);
  const have = await db.select({ id: milestones.id, key: milestones.externalKey, dueAt: milestones.dueAt }).from(milestones)
    .where(and(eq(milestones.listingId, l.id), eq(milestones.origin, 'scraped')));
  for (const w of want) {
    const h = have.find((x) => x.key === w.externalKey);
    if (!h) await db.insert(milestones).values(w).onConflictDoNothing();
    else if (h.dueAt.getTime() !== w.dueAt.getTime()) await db.update(milestones).set({ dueAt: w.dueAt, updatedAt: new Date() }).where(eq(milestones.id, h.id));
  }
  const gone = have.filter((h) => !want.some((w) => w.externalKey === h.key)).map((h) => h.id);
  if (gone.length) await db.delete(milestones).where(inArray(milestones.id, gone));
}

export async function deleteManualListing(userId: string, id: string): Promise<Result> {
  if (!isUuid(id)) return 'not_found';
  const rows = await db
    .delete(listings)
    .where(and(eq(listings.id, id), eq(listings.source, 'manual'), eq(listings.createdBy, userId)))
    .returning({ id: listings.id });
  return rows.length ? 'ok' : 'not_found';
}

export async function getStages(userId: string): Promise<Map<string, Stage>> {
  const rows = await db.select({ id: userListings.listingId, stage: userListings.stage }).from(userListings).where(eq(userListings.userId, userId));
  return new Map(rows.map((r) => [r.id, r.stage]));
}
