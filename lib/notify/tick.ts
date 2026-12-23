// Hourly tick: queue reminders (+ change alerts), reset stuck rows, claim ≤200 due rows,
// deliver via injected senders, record outcome, write the 'tick' heartbeat.

import { and, eq, gt, inArray, isNull, lt, lte, notExists, or, sql } from 'drizzle-orm';
import { db as defaultDb } from '@/lib/db';
import * as schema from '@/lib/db/schema';
import { beat, type Db } from '@/lib/jobs/heartbeat';
import { planReminders, RESULTS_GRACE_MS, WINDOW_MS, type PlanMilestone, type PlannedNotif } from './plan';
import { queueChangeAlerts } from './changes';
import { DEFAULT_PREFS, nullSenders, type OutgoingNotif, type Prefs, type Senders } from './types';

export type { Senders } from './types';
export { nullSenders } from './types';

const { notifications, milestones, userListings, listings, userMilestoneDone, notificationPrefs, pushSubscriptions, users, heartbeats } = schema;

const MIN = 60_000;
const STUCK_MS = 10 * MIN;
const CLAIM_LIMIT = 200;
const MAX_ATTEMPTS = 5;
const INSERT_CHUNK = 500;
const ACTIVE_STAGES = ['saved', 'applied', 'shortlisted'] as const;

export type TickResult = { queued: number; sent: number; failed: number; skipped: number };

export function toPrefs(row: typeof notificationPrefs.$inferSelect | undefined): Prefs {
  if (!row) return DEFAULT_PREFS;
  return {
    tz: row.tz,
    offsetsMin: row.offsetsMin,
    push: row.push,
    email: row.email,
    emailMode: row.emailMode,
    quietStart: row.quietStart,
    quietEnd: row.quietEnd,
    digestHour: row.digestHour,
  };
}

async function queueReminders(db: Db, now: Date, lastTickAt: Date | null): Promise<number> {
  const prefRows = await db.select().from(notificationPrefs);
  const prefsByUser = new Map(prefRows.map((r) => [r.userId, toPrefs(r)]));
  const maxOffset = Math.max(1440, ...DEFAULT_PREFS.offsetsMin, ...prefRows.flatMap((r) => r.offsetsMin));
  const horizon = new Date(now.getTime() + WINDOW_MS + maxOffset * MIN);
  const oldest = new Date(now.getTime() - RESULTS_GRACE_MS);

  const rows = await db
    .select({
      id: milestones.id,
      listingId: milestones.listingId,
      kind: milestones.kind,
      name: milestones.name,
      dueAt: milestones.dueAt,
      userId: userListings.userId,
      listingTitle: listings.title,
    })
    .from(userListings)
    .innerJoin(
      milestones,
      and(eq(milestones.listingId, userListings.listingId), or(isNull(milestones.userId), eq(milestones.userId, userListings.userId))),
    )
    .innerJoin(listings, eq(listings.id, userListings.listingId))
    .where(
      and(
        inArray(userListings.stage, [...ACTIVE_STAGES]),
        eq(userListings.muted, false),
        gt(milestones.dueAt, oldest),
        lte(milestones.dueAt, horizon),
        notExists(
          db
            .select({ one: sql`1` })
            .from(userMilestoneDone)
            .where(and(eq(userMilestoneDone.userId, userListings.userId), eq(userMilestoneDone.milestoneId, milestones.id))),
        ),
      ),
    );

  const byUser = new Map<string, PlanMilestone[]>();
  for (const r of rows) {
    const list = byUser.get(r.userId) ?? [];
    list.push(r);
    byUser.set(r.userId, list);
  }
  const planned: PlannedNotif[] = [];
  for (const [userId, ms] of byUser) {
    planned.push(...planReminders({ now, milestones: ms, prefs: prefsByUser.get(userId) ?? DEFAULT_PREFS, lastTickAt }));
  }

  let queued = 0;
  for (let i = 0; i < planned.length; i += INSERT_CHUNK) {
    const ins = await db
      .insert(notifications)
      .values(planned.slice(i, i + INSERT_CHUNK))
      .onConflictDoNothing({ target: notifications.dedupeKey })
      .returning({ id: notifications.id });
    queued += ins.length;
  }
  return queued;
}

async function claim(db: Db, now: Date): Promise<string[]> {
  const ts = now.toISOString();
  await db
    .update(notifications)
    .set({ status: 'pending', claimedAt: null })
    .where(and(eq(notifications.status, 'sending'), lt(notifications.claimedAt, new Date(now.getTime() - STUCK_MS))));
  const res = await db.execute<{ id: string }>(sql`
    update notifications
       set status = 'sending', claimed_at = ${ts}::timestamptz, attempts = attempts + 1
     where id in (
       select id from notifications
        where status = 'pending' and send_after <= ${ts}::timestamptz
        order by send_after
        for update skip locked
        limit ${CLAIM_LIMIT})
    returning id`);
  return res.rows.map((r) => r.id);
}

type Outcome = { kind: 'sent' } | { kind: 'skipped'; reason: string } | { kind: 'error' };

async function deliver(db: Db, ids: string[], senders: Senders, now: Date): Promise<Omit<TickResult, 'queued'>> {
  const result = { sent: 0, failed: 0, skipped: 0 };
  if (ids.length === 0) return result;

  const rows = await db
    .select({
      n: notifications,
      currentDue: milestones.dueAt,
      doneAt: userMilestoneDone.doneAt,
    })
    .from(notifications)
    .leftJoin(milestones, eq(milestones.id, notifications.milestoneId))
    .leftJoin(
      userMilestoneDone,
      and(eq(userMilestoneDone.milestoneId, notifications.milestoneId), eq(userMilestoneDone.userId, notifications.userId)),
    )
    .where(inArray(notifications.id, ids));

  const userIds = [...new Set(rows.map((r) => r.n.userId))];
  const subs = rows.some((r) => r.n.channel === 'push')
    ? await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds))
    : [];
  const emails = rows.some((r) => r.n.channel === 'email')
    ? await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, userIds))
    : [];
  const emailByUser = new Map(emails.map((u) => [u.id, u.email]));
  const gone = new Set<string>();
  const subErr = new Set<string>();
  const subOk = new Set<string>();

  const outcomes = new Map<string, Outcome>();
  for (const { n, currentDue, doneAt } of rows) {
    const out: OutgoingNotif = { id: n.id, type: n.type, title: n.title, body: n.body, url: n.url, dedupeKey: n.dedupeKey };
    let o: Outcome;
    if (n.type === 'reminder' && n.milestoneId && n.dueAtSnapshot && (!currentDue || currentDue.getTime() !== n.dueAtSnapshot.getTime())) {
      o = { kind: 'skipped', reason: 'moved' }; // the moved milestone gets fresh epoch keys
    } else if (n.type === 'reminder' && doneAt) {
      o = { kind: 'skipped', reason: 'done' };
    } else if (n.channel === 'inbox') {
      o = { kind: 'sent' }; // the inbox IS the row
    } else if (n.channel === 'push') {
      const mine = subs.filter((s) => s.userId === n.userId && !gone.has(s.id));
      if (mine.length === 0) o = { kind: 'skipped', reason: 'no_subscription' };
      else {
        const res = await Promise.all(
          mine.map(async (s) => {
            let r: Awaited<ReturnType<Senders['push']>>;
            try {
              r = await senders.push({ id: s.id, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, out);
            } catch {
              r = 'error';
            }
            if (r === 'gone') gone.add(s.id);
            else if (r === 'error') subErr.add(s.id);
            else if (r === 'ok') subOk.add(s.id);
            return r;
          }),
        );
        if (res.includes('ok')) o = { kind: 'sent' };
        else if (res.includes('error')) o = { kind: 'error' };
        else if (res.includes('skipped')) o = { kind: 'skipped', reason: 'not_configured' };
        else o = { kind: 'skipped', reason: 'no_subscription' };
      }
    } else {
      const to = emailByUser.get(n.userId);
      if (!to) o = { kind: 'skipped', reason: 'no_email' };
      else {
        let r: Awaited<ReturnType<Senders['email']>>;
        try {
          r = await senders.email(to, out);
        } catch {
          r = 'error';
        }
        o = r === 'ok' ? { kind: 'sent' } : r === 'skipped' ? { kind: 'skipped', reason: 'not_configured' } : { kind: 'error' };
      }
    }
    outcomes.set(n.id, o);
  }

  const sentIds: string[] = [];
  const errIds: string[] = [];
  const skippedBy = new Map<string, string[]>();
  for (const [id, o] of outcomes) {
    if (o.kind === 'sent') sentIds.push(id);
    else if (o.kind === 'error') errIds.push(id);
    else skippedBy.set(o.reason, [...(skippedBy.get(o.reason) ?? []), id]);
  }
  result.sent = sentIds.length;
  result.failed = errIds.length;
  result.skipped = [...skippedBy.values()].reduce((a, b) => a + b.length, 0);

  const writes: Promise<unknown>[] = [];
  if (sentIds.length)
    writes.push(db.update(notifications).set({ status: 'sent', sentAt: now, lastError: null }).where(inArray(notifications.id, sentIds)));
  for (const [reason, sids] of skippedBy)
    writes.push(db.update(notifications).set({ status: 'skipped', lastError: reason }).where(inArray(notifications.id, sids)));
  if (errIds.length)
    writes.push(
      db
        .update(notifications)
        .set({
          status: sql`case when ${notifications.attempts} >= ${MAX_ATTEMPTS} then 'failed'::notif_status else 'pending'::notif_status end`,
          lastError: 'send_error',
          claimedAt: null,
        })
        .where(inArray(notifications.id, errIds)),
    );
  if (gone.size) writes.push(db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, [...gone])));
  const errOnly = [...subErr].filter((id) => !gone.has(id));
  if (errOnly.length)
    writes.push(
      db.update(pushSubscriptions).set({ failCount: sql`${pushSubscriptions.failCount} + 1` }).where(inArray(pushSubscriptions.id, errOnly)),
    );
  if (subOk.size)
    writes.push(db.update(pushSubscriptions).set({ lastOkAt: now, failCount: 0 }).where(inArray(pushSubscriptions.id, [...subOk])));
  await Promise.all(writes);
  return result;
}

/** Sends everything that is due. Build updates call this directly so they do not wait for the hourly tick. */
export async function flushDue(db: Db, senders: Senders, now = new Date()): Promise<Omit<TickResult, 'queued'>> {
  return deliver(db, await claim(db, now), senders, now);
}

export async function runTick(deps: { db?: Db; senders?: Senders; now?: Date } = {}): Promise<TickResult> {
  const db = deps.db ?? defaultDb;
  const senders = deps.senders ?? nullSenders;
  const now = deps.now ?? new Date();
  const started = Date.now();
  try {
    const hb = await db.select({ lastOkAt: heartbeats.lastOkAt }).from(heartbeats).where(eq(heartbeats.name, 'tick'));
    const lastTickAt = hb[0]?.lastOkAt ?? null;

    let queued = await queueReminders(db, now, lastTickAt);
    queued += await queueChangeAlerts(db, lastTickAt ?? new Date(now.getTime() - WINDOW_MS), now);

    const r = await flushDue(db, senders, now);
    await beat('tick', { ok: true, durationMs: Date.now() - started }, db, now);
    return { queued, ...r };
  } catch (e) {
    try {
      await beat('tick', { ok: false, error: e instanceof Error ? e.name : 'failed', durationMs: Date.now() - started }, db, now);
    } catch {
      // DB unreachable: /api/health reports it.
    }
    throw e;
  }
}
