import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Report } from '@/lib/builds/status';

const url = process.env.TEST_DATABASE_URL;
if (url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED)) throw new Error('refusing to run on production');
const authMock = vi.fn();
vi.mock('@/lib/auth', () => ({ auth: () => authMock() }));

describe.skipIf(!url)('builds, alerts and inbox (test database)', () => {
  const tag = `bld-${crypto.randomUUID()}`;
  const [A, B] = [`${tag}-a`, `${tag}-b`];
  const now = new Date();
  let m: { b: typeof import('@/lib/builds/queries'); c: typeof import('@/lib/notify/changes'); p: typeof import('@/lib/notify/prefs'); t: typeof import('@/lib/notify/tick'); s: typeof import('@/lib/db/schema'); db: typeof import('@/lib/db')['db'] };
  const rep = (o: Partial<Report> = {}): Report => ({ key: 'k', name: 'Bot', goal: null, percent: 20, done: ['d'], inProgress: ['i'], next: ['n'], blockers: [], ...o });
  const inbox = async (u: string) => (await m.p.getInbox(u)).items;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    m = {
      b: await import('@/lib/builds/queries'), c: await import('@/lib/notify/changes'), p: await import('@/lib/notify/prefs'),
      t: await import('@/lib/notify/tick'), s: await import('@/lib/db/schema'), db: (await import('@/lib/db')).db,
    };
    await m.db.insert(m.s.users).values([{ id: A, email: `${A}@t.test` }, { id: B, email: `${B}@t.test` }]);
  });
  afterAll(async () => {
    const { like, inArray } = await import('drizzle-orm');
    await m.db.delete(m.s.listings).where(like(m.s.listings.externalId, `${tag}%`));
    await m.db.delete(m.s.users).where(inArray(m.s.users.id, [A, B]));
  });

  it('stores a report once, alerts when finished, and keeps owners apart', async () => {
    const first = await m.b.saveReport(A, rep());
    expect(first).toMatchObject({ changed: true, alerted: false });
    expect(await m.b.saveReport(A, rep())).toMatchObject({ id: first.id, changed: false });
    expect(await m.b.saveReport(A, rep({ percent: 100, inProgress: [], next: [] }))).toMatchObject({ id: first.id, alerted: true });
    const push = vi.fn(async () => 'ok' as const);
    await m.t.flushDue(m.db, { push, email: async () => 'ok' }, new Date(Date.now() + 1000));
    expect((await inbox(A)).map((n) => n.title)).toEqual(['Finished: Bot']);
    expect(await m.b.listBuilds(B)).toEqual([]);
    expect(await m.b.deleteBuild(B, first.id)).toBe(false);
    const [view] = await m.b.listBuilds(A);
    expect(view).toMatchObject({ percent: 100, state: 'finished' });
    expect(view.log).toHaveLength(2);
    await m.p.markRead(A, { all: true });
    expect((await m.p.getInbox(A)).unread).toBe(0);
  });

  it('a moved deadline alerts followers once; muted ones hear nothing', async () => {
    const [l] = await m.db.insert(m.s.listings).values({ source: 'devpost', externalId: `${tag}-1`, url: 'https://x/1', title: 'Moved Hack' }).returning();
    await m.db.insert(m.s.userListings).values([{ userId: A, listingId: l.id }, { userId: B, listingId: l.id, muted: true }]);
    await m.db.insert(m.s.listingChanges).values({ listingId: l.id, field: 'registration_deadline', old: '2027-01-01T10:00:00.000Z', new: '2027-01-05T10:00:00.000Z', kind: 'deadline_moved', detectedAt: now });
    const since = new Date(now.getTime() - 60_000);
    expect(await m.c.queueChangeAlerts(m.db, since, now)).toBeGreaterThan(0);
    expect(await m.c.queueChangeAlerts(m.db, since, now)).toBe(0);
    const rows = await m.db.select().from(m.s.notifications).where(and(eq(m.s.notifications.listingId, l.id), eq(m.s.notifications.channel, 'inbox')));
    expect(rows.map((r) => r.userId)).toEqual([A]);
    expect(rows[0].body).toMatch(/^Registration date moved from .* to .*\.$/);
  });

  it('tells about new top finds once', async () => {
    await m.db.insert(m.s.listings).values({ source: 'devpost', externalId: `${tag}-2`, url: 'https://x/2', title: 'Big One', valueTier: 'top', prizeInr: 500_000 });
    expect(await m.c.queueNewFinds(m.db, now)).toBeGreaterThan(0);
    expect(await m.c.queueNewFinds(m.db, new Date(now.getTime() + 60_000))).toBe(0);
    const [row] = await m.db.select().from(m.s.notifications).where(and(eq(m.s.notifications.userId, A), eq(m.s.notifications.type, 'digest'), eq(m.s.notifications.channel, 'inbox')));
    expect(row.body).toContain('Big One (₹5 lakh)');
  });

  it('prefs: validates, saves, and an endpoint belongs to whoever subscribed last', async () => {
    expect(m.p.prefsSchema.safeParse({ tz: 'Mars/Base' }).success).toBe(false);
    expect(m.p.prefsSchema.safeParse({ quietStart: 60 }).success).toBe(false);
    expect(m.p.prefsSchema.safeParse({ offsetsMin: [] }).success).toBe(false);
    const saved = await m.p.savePrefs(A, m.p.prefsSchema.parse({ offsetsMin: [60, 1440, 60], quietStart: 1380, quietEnd: 420 }));
    expect(saved).toMatchObject({ offsetsMin: [1440, 60], quietStart: 1380 });
    const s = { endpoint: `https://push.example.test/${tag}`, keys: { p256dh: 'p', auth: 'a' } };
    await m.p.saveSubscription(A, s);
    await m.p.removeSubscription(B, s.endpoint);
    expect(await m.db.select().from(m.s.pushSubscriptions).where(eq(m.s.pushSubscriptions.endpoint, s.endpoint))).toHaveLength(1);
  });

  it('routes refuse callers who are not signed in', async () => {
    authMock.mockResolvedValue(null);
    const post = (body = '{}') => new Request('http://x', { method: 'POST', body });
    const { POST: report } = await import('@/app/api/me/builds/report/route');
    const { GET: prefs } = await import('@/app/api/me/notification-prefs/route');
    const { POST: test } = await import('@/app/api/me/push/test/route');
    const { POST: sub } = await import('@/app/api/me/push-subscriptions/route');
    for (const r of [await report(post()), await prefs(), await test(), await sub(post())]) expect(r.status).toBe(401);
  });
});
