import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import { listingChanges, listings, milestones, notificationPrefs, notifications, userListings, users } from '@/lib/db/schema';
import type { Db } from '@/lib/jobs/heartbeat';
import { formatInr } from '@/lib/value/money';
import { applyQuietHours, formatDue } from './plan';
import { DEFAULT_PREFS, type Channel, type Prefs } from './types';

type NotifRow = typeof notifications.$inferInsert;
const OVERLAP_MS = 10 * 60_000; // re-read a little; the dedupe key stops repeats
const FIELD: Record<string, string> = {
  registration_deadline: 'Registration', ends_at: 'Submission', starts_at: 'Start', 'milestone:reg': 'Registration', 'milestone:sub': 'Submission',
};

async function prefsMap(db: Db): Promise<Map<string, Prefs>> {
  return new Map((await db.select().from(notificationPrefs)).map((p) => [p.userId, p as Prefs]));
}

/** One row per channel the user has on. The inbox always gets a copy. */
export function fanOut(base: Omit<NotifRow, 'channel' | 'dedupeKey' | 'sendAfter'>, key: string, prefs: Prefs, now: Date, email = true): NotifRow[] {
  const channels: Channel[] = [...(prefs.push ? (['push'] as const) : []), ...(prefs.email && email ? (['email'] as const) : []), 'inbox'];
  return channels.map((channel) => ({ ...base, channel, dedupeKey: `${key}:${channel}`, sendAfter: channel === 'inbox' ? now : applyQuietHours(now, prefs) }));
}

export async function insertNotifs(db: Db, rows: NotifRow[]): Promise<number> {
  if (!rows.length) return 0;
  return (await db.insert(notifications).values(rows).onConflictDoNothing({ target: notifications.dedupeKey }).returning({ id: notifications.id })).length;
}

/** Deadline moved, new round or results posted, for every listing the user follows and has not muted. */
export async function queueChangeAlerts(db: Db, since: Date, now = new Date()): Promise<number> {
  const rows = await db
    .select({ c: listingChanges, title: listings.title, userId: userListings.userId, milestone: milestones.name })
    .from(listingChanges)
    .innerJoin(listings, eq(listings.id, listingChanges.listingId))
    .innerJoin(userListings, and(eq(userListings.listingId, listingChanges.listingId), eq(userListings.muted, false)))
    .leftJoin(milestones, eq(milestones.id, listingChanges.milestoneId))
    .where(and(gt(listingChanges.detectedAt, new Date(since.getTime() - OVERLAP_MS)), inArray(userListings.stage, ['saved', 'applied', 'shortlisted', 'accepted'])))
    .orderBy(asc(listingChanges.detectedAt));
  if (!rows.length) return 0;
  const prefs = await prefsMap(db);
  return insertNotifs(db, rows.flatMap(({ c, title, userId, milestone }) => {
    const p = prefs.get(userId) ?? DEFAULT_PREFS;
    const what = milestone ?? `${FIELD[c.field] ?? 'A date'} date`;
    const when = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? formatDue(new Date(v), p.tz) : 'an unknown date');
    const text =
      c.kind === 'results_posted' ? { type: 'results' as const, title: `Results are out: ${title}`, body: 'The organiser has announced winners. Open it to check yours.' }
      : c.kind === 'round_added' ? { type: 'new_round' as const, title: `New round: ${title}`, body: c.new ?? 'A new round was added.' }
      : c.kind === 'cancelled' ? { type: 'deadline_changed' as const, title: `Cancelled: ${title}`, body: 'The organiser cancelled this.' }
      : { type: 'deadline_changed' as const, title: `Date changed: ${title}`, body: `${what} moved from ${when(c.old)} to ${when(c.new)}.` };
    return fanOut({ userId, listingId: c.listingId, milestoneId: null, url: `/h/${c.listingId}`, ...text }, `chg:${c.id}:${userId}`, p, now);
  }));
}

/** Once a day: what turned up since the last note that is worth applying to. */
export async function queueNewFinds(db: Db, now = new Date()): Promise<number> {
  const people = await db.select({ id: users.id }).from(users);
  if (!people.length) return 0;
  const found = await db
    .select({ id: listings.id, title: listings.title, inr: listings.prizeInr, at: listings.firstSeenAt, closes: listings.registrationDeadline, dup: listings.dupOf })
    .from(listings)
    .where(and(eq(listings.valueTier, 'top'), gt(listings.firstSeenAt, new Date(now.getTime() - 48 * 3_600_000))))
    .orderBy(asc(listings.registrationDeadline));
  const fresh = found.filter((f) => !f.dup && (!f.closes || f.closes > now));
  if (!fresh.length) return 0;
  const prefs = await prefsMap(db);
  const seen = await db.select({ userId: notifications.userId, body: notifications.dedupeKey, at: notifications.createdAt }).from(notifications)
    .where(and(eq(notifications.type, 'digest'), eq(notifications.channel, 'inbox'), gt(notifications.createdAt, new Date(now.getTime() - 48 * 3_600_000))));
  const day = now.toISOString().slice(0, 10);
  const rows = people.flatMap(({ id }) => {
    const last = Math.max(0, ...seen.filter((s) => s.userId === id).map((s) => s.at.getTime()));
    const mine = fresh.filter((f) => f.at.getTime() > last);
    if (!mine.length) return [];
    const names = mine.slice(0, 3).map((f) => (f.inr ? `${f.title} (${formatInr(f.inr)})` : f.title)).join(', ');
    return fanOut({
      userId: id, listingId: mine.length === 1 ? mine[0].id : null, milestoneId: null, type: 'digest',
      title: mine.length === 1 ? 'New and worth applying to' : `${mine.length} new ones worth applying to`,
      body: names + (mine.length > 3 ? ` and ${mine.length - 3} more` : ''), url: mine.length === 1 ? `/h/${mine[0].id}` : '/',
    }, `new:${day}:${id}`, prefs.get(id) ?? DEFAULT_PREFS, now, false);
  });
  return insertNotifs(db, rows);
}
