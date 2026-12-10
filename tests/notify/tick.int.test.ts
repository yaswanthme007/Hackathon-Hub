import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { eq } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';
import { runTick } from '@/lib/notify/tick';
import { readHealth } from '@/lib/jobs/heartbeat';
import type { Senders, OutgoingNotif } from '@/lib/notify/types';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);
const MIN = 60_000;
const HOUR = 60 * MIN;

describe.skipIf(!url)('runTick (integration)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const db = drizzle(neon(url!), { schema });
  const { users, listings, userListings, milestones, userMilestoneDone, notificationPrefs, pushSubscriptions, notifications } = schema;
  const tag = `a4-${Date.now()}`;
  const userId = `${tag}-user`;
  const N = new Date(Math.floor(Date.now() / MIN) * MIN);
  let listingId = '';
  let m1 = '';
  let m2 = '';
  let m3 = '';

  const calls: { channel: 'push' | 'email'; n: OutgoingNotif }[] = [];
  const senders: Senders = {
    push: async (_s, n) => (calls.push({ channel: 'push', n }), 'ok'),
    email: async (_to, n) => (calls.push({ channel: 'email', n }), 'ok'),
  };
  const mine = (ms: string) => calls.filter((c) => c.n.dedupeKey.startsWith(`rem:${userId}:${ms}:`));
  const rowsFor = (ms: string) => db.select().from(notifications).where(eq(notifications.milestoneId, ms));

  beforeAll(async () => {
    await db.insert(users).values({ id: userId, email: `${tag}@example.test` });
    const [l] = await db
      .insert(listings)
      .values({ source: 'manual', externalId: tag, url: `https://example.com/${tag}`, title: 'Tick Test Hack' })
      .returning({ id: listings.id });
    listingId = l.id;
    await db.insert(userListings).values({ userId, listingId, stage: 'saved' });
    await db.insert(notificationPrefs).values({ userId, offsetsMin: [180], push: true, email: true, emailMode: 'important' });
    await db.insert(pushSubscriptions).values({ userId, endpoint: `https://push.example.test/${tag}`, p256dh: 'p', auth: 'a' });
    const due = new Date(N.getTime() + 3 * HOUR + 10 * MIN); // fire(180) = N+10m → in window, send_after = N-20m
    const ins = await db
      .insert(milestones)
      .values([
        { listingId, userId: null, kind: 'submission', name: 'Submission', dueAt: due, origin: 'user' },
        // user's own milestone, due later: queued in tick 3, moved before it is sent
        { listingId, userId, kind: 'round', name: 'Round 2', dueAt: new Date(N.getTime() + 27 * HOUR + 40 * MIN), origin: 'user' },
        { listingId, userId: null, kind: 'submission', name: 'Done one', dueAt: due, origin: 'user' },
      ])
      .returning({ id: milestones.id });
    [m1, m2, m3] = ins.map((r) => r.id);
    await db.insert(userMilestoneDone).values({ userId, milestoneId: m3 });
  });

  afterAll(async () => {
    await db.delete(listings).where(eq(listings.id, listingId)); // cascades milestones/notifications/user_listings
    await db.delete(users).where(eq(users.id, userId)); // cascades prefs/subs/done
    await db.delete(schema.heartbeats).where(eq(schema.heartbeats.name, 'tick')); // written only by this test
  });

  it('two consecutive ticks: one row per channel, sender called once per channel', async () => {
    const r1 = await runTick({ db, senders, now: N });
    expect(r1.queued).toBeGreaterThanOrEqual(3);
    const rows = await rowsFor(m1);
    expect(rows.map((r) => r.channel).sort()).toEqual(['email', 'inbox', 'push']);
    expect(rows.every((r) => r.status === 'sent' && r.attempts === 1)).toBe(true);
    expect(rows[0].url).toBe(`/h/${listingId}`);
    expect(mine(m1).map((c) => c.channel).sort()).toEqual(['email', 'push']);

    await runTick({ db, senders, now: new Date(N.getTime() + 5 * MIN) });
    expect(await rowsFor(m1)).toHaveLength(3);
    expect(mine(m1)).toHaveLength(2);
    expect(await rowsFor(m3)).toHaveLength(0); // done milestones are never reminded
  });

  it('health includes tick', async () => {
    const h = await readHealth(new Date(N.getTime() + 10 * MIN), db);
    expect(h.checks.tick).toMatchObject({ ok: true });
  });

  it('Review Focus 1: moved deadline → stale reminder skipped, fresh one sent exactly once', async () => {
    const t3 = new Date(N.getTime() + 24 * HOUR); // fire(m2) = N+24h40m → in window, send_after N+24h10m (pending)
    await runTick({ db, senders, now: t3 });
    const queued = await rowsFor(m2);
    expect(queued).toHaveLength(3);
    expect(queued.every((r) => r.status === 'pending')).toBe(true);

    const moved = new Date(N.getTime() + 28 * HOUR);
    await db.update(milestones).set({ dueAt: moved }).where(eq(milestones.id, m2));
    const t4 = new Date(t3.getTime() + 40 * MIN); // gap 40m (no downtime); fire(moved) = N+25h = t4+20m
    await runTick({ db, senders, now: t4 });

    const rows = await rowsFor(m2);
    const old = rows.filter((r) => r.dueAtSnapshot!.getTime() !== moved.getTime());
    const fresh = rows.filter((r) => r.dueAtSnapshot!.getTime() === moved.getTime());
    expect(old.map((r) => [r.status, r.lastError])).toEqual([['skipped', 'moved'], ['skipped', 'moved'], ['skipped', 'moved']]);
    expect(fresh.map((r) => r.status)).toEqual(['sent', 'sent', 'sent']);
    expect(fresh[0].dedupeKey).toContain(`:${Math.floor(moved.getTime() / 1000)}:180:`);
    expect(mine(m2).map((c) => c.channel).sort()).toEqual(['email', 'push']);
    expect(mine(m2).every((c) => c.n.body.includes('Round 2'))).toBe(true);
  });
});
