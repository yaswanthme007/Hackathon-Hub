import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { builds, buildUpdates, listings, userListings } from '@/lib/db/schema';
import { normalizeUrl } from '@/lib/listings/normalize';
import { fanOut, insertNotifs } from '@/lib/notify/changes';
import { getPrefs } from '@/lib/notify/prefs';
import { isVisible } from '@/lib/pipeline/queries';
import { isUuid } from '@/lib/pipeline/schemas';
import { alertFor, stateOf, type Report } from './status';

/** Saves a report. Returns false when nothing changed since the last one. */
export async function saveReport(userId: string, r: Report, now = new Date()): Promise<{ id: string; changed: boolean; alerted: boolean }> {
  const [prev] = await db.select().from(builds).where(and(eq(builds.userId, userId), eq(builds.key, r.key)));
  const state = stateOf(r);
  const same =
    prev && prev.percent === r.percent && prev.state === state && prev.name === r.name && (prev.goal ?? null) === (r.goal ?? null) &&
    JSON.stringify([prev.done, prev.inProgress, prev.next, prev.blockers]) === JSON.stringify([r.done, r.inProgress, r.next, r.blockers]);
  if (same) return { id: prev.id, changed: false, alerted: false };

  let listingId = prev?.listingId ?? null;
  if (!listingId && r.listingUrl) {
    const [l] = await db.select({ id: listings.id }).from(userListings).innerJoin(listings, eq(listings.id, userListings.listingId))
      .where(and(eq(userListings.userId, userId), eq(listings.url, normalizeUrl(r.listingUrl)))).limit(1);
    listingId = l?.id ?? null;
  }
  const set = { name: r.name, goal: r.goal ?? null, percent: r.percent, state, done: r.done, inProgress: r.inProgress, next: r.next, blockers: r.blockers, listingId, updatedAt: now };
  const [row] = await db.insert(builds).values({ userId, key: r.key, ...set }).onConflictDoUpdate({ target: [builds.userId, builds.key], set }).returning({ id: builds.id });
  await db.insert(buildUpdates).values({ buildId: row.id, percent: r.percent, state, note: (state === 'blocked' ? r.blockers[0] : r.done[0] ?? r.inProgress[0] ?? r.next[0] ?? 'Started').slice(0, 300), createdAt: now });

  const alert = alertFor(prev ?? null, { percent: r.percent, state }, r.name, r);
  if (alert)
    await insertNotifs(db, fanOut({ userId, listingId, milestoneId: null, type: 'build', url: '/builds', ...alert }, `bld:${row.id}:${now.getTime()}`, await getPrefs(userId), now, state !== 'building'));
  return { id: row.id, changed: true, alerted: !!alert };
}

export async function listBuilds(userId: string) {
  const rows = await db.select({ b: builds, listingTitle: listings.title, deadline: listings.endsAt, closes: listings.registrationDeadline })
    .from(builds).leftJoin(listings, eq(listings.id, builds.listingId)).where(eq(builds.userId, userId)).orderBy(desc(builds.updatedAt));
  const ids = rows.map((r) => r.b.id);
  const log = ids.length ? await db.select().from(buildUpdates).where(inArray(buildUpdates.buildId, ids)).orderBy(desc(buildUpdates.createdAt)).limit(200) : [];
  return rows.map(({ b, listingTitle, deadline, closes }) => ({
    id: b.id, name: b.name, goal: b.goal, percent: b.percent, state: b.state, done: b.done, inProgress: b.inProgress, next: b.next, blockers: b.blockers,
    updatedAt: b.updatedAt.toISOString(), listing: b.listingId && listingTitle ? { id: b.listingId, title: listingTitle, due: (deadline ?? closes)?.toISOString() ?? null } : null,
    log: log.filter((u) => u.buildId === b.id).slice(0, 6).map((u) => ({ id: u.id, percent: u.percent, state: u.state, note: u.note, at: u.createdAt.toISOString() })),
  }));
}
export type BuildView = Awaited<ReturnType<typeof listBuilds>>[number];

export async function linkBuild(userId: string, id: string, listingId: string | null): Promise<boolean> {
  if (!isUuid(id) || (listingId && !(await isVisible(userId, listingId)))) return false;
  return (await db.update(builds).set({ listingId }).where(and(eq(builds.id, id), eq(builds.userId, userId))).returning({ id: builds.id })).length > 0;
}
export async function deleteBuild(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  return (await db.delete(builds).where(and(eq(builds.id, id), eq(builds.userId, userId))).returning({ id: builds.id })).length > 0;
}
