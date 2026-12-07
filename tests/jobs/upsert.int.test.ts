import { describe, it, expect, beforeEach } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { eq, sql } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';
import { upsertListings } from '@/lib/jobs/upsert';
import { runScrape } from '@/lib/jobs/scrape';
import { beat, readHealth } from '@/lib/jobs/heartbeat';
import type { ListingInput } from '@/lib/listings/types';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);
const DAY = 86_400_000;

describe.skipIf(!url)('upsert + scrape job (test branch)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const db = drizzle(neon(url!), { schema });
  const { listings, listingChanges, userListings, users, scrapeRuns, heartbeats } = schema;

  const row = (id: string, o: Partial<ListingInput> = {}): ListingInput => ({
    source: 'devpost', externalId: id, url: `https://Example.com/${id}/`, title: 'T ' + id, description: null,
    imageUrl: null, organizer: null, prizeText: null, tags: [], mode: 'online', location: null, city: null,
    country: null, participants: 0, registrationDeadline: null, startsAt: null, endsAt: null,
    winnersAnnounced: null, ...o,
  });

  beforeEach(async () => {
    await db.execute(sql`truncate table listing_changes, user_listings, listings, scrape_runs, heartbeats cascade`);
  });

  it('inserts then re-upserts without changes, advancing last_seen_at', async () => {
    const rows = [row('a'), row('b'), row('c')];
    expect(await upsertListings(rows, db)).toEqual({ inserted: 3, updated: 0, changes: 0 });
    const [before] = await db.select().from(listings).where(eq(listings.externalId, 'a'));
    expect(before.url).toBe('https://example.com/a');
    await new Promise((r) => setTimeout(r, 20));
    expect(await upsertListings(rows, db)).toEqual({ inserted: 0, updated: 3, changes: 0 });
    const [after] = await db.select().from(listings).where(eq(listings.externalId, 'a'));
    expect(after.lastSeenAt.getTime()).toBeGreaterThan(before.lastSeenAt.getTime());
    expect(await db.select().from(listingChanges)).toHaveLength(0);
  });

  it('dedupes duplicate keys inside one batch', async () => {
    expect((await upsertListings([row('a'), row('a', { title: 'second' })], db)).inserted).toBe(1);
    const [r] = await db.select().from(listings);
    expect(r.title).toBe('second');
  });

  it('records deadline_moved when the deadline shifts 2 days', async () => {
    const d = new Date('2030-01-10T00:00:00Z');
    await upsertListings([row('a', { registrationDeadline: d })], db);
    const r = await upsertListings([row('a', { registrationDeadline: new Date(d.getTime() + 2 * DAY) })], db);
    expect(r.changes).toBe(1);
    const ch = await db.select().from(listingChanges);
    expect(ch).toHaveLength(1);
    expect(ch[0].kind).toBe('deadline_moved');
    expect(ch[0].field).toBe('registration_deadline');
  });

  it('keeps stored deadline when incoming is null', async () => {
    const d = new Date('2030-01-10T00:00:00Z');
    await upsertListings([row('a', { registrationDeadline: d })], db);
    const r = await upsertListings([row('a', { registrationDeadline: null })], db);
    expect(r.changes).toBe(0);
    const [s] = await db.select().from(listings);
    expect(s.registrationDeadline?.getTime()).toBe(d.getTime());
  });

  it('populates prize_usd from prizeText', async () => {
    await upsertListings([row('a', { prizeText: '$5,000 in prizes' })], db);
    const [s] = await db.select().from(listings);
    expect(s.prizeUsd).toBe(5000);
    expect(s.contentHash).toBeTruthy();
  });

  it('runScrape cleanup deletes old unreferenced listings only, logs runs and heartbeat', async () => {
    const old = new Date(Date.now() - 61 * DAY);
    await upsertListings(
      [row('old', { endsAt: old }), row('kept', { endsAt: old }), row('noend', { endsAt: null }),
       row('recent', { endsAt: new Date(Date.now() - 10 * DAY) })],
      db,
    );
    const [u] = await db.insert(users).values({ id: 'u-t5', email: 't5@example.com' }).returning();
    const [kept] = await db.select().from(listings).where(eq(listings.externalId, 'kept'));
    await db.insert(userListings).values({ userId: u.id, listingId: kept.id });

    const res = await runScrape({
      db,
      sources: ['devpost', 'devfolio'],
      scrapers: { devpost: async () => [], devfolio: async () => { throw new Error('boom'); } },
    });
    expect(res.ok).toBe(false);
    const left = (await db.select().from(listings)).map((l) => l.externalId).sort();
    expect(left).toEqual(['kept', 'noend', 'recent']);
    const runs = await db.select().from(scrapeRuns);
    expect(runs).toHaveLength(2);
    expect(runs.find((r) => r.source === 'devfolio')?.error).toContain('boom');
    const h = await readHealth(new Date(), db);
    expect(h.ok).toBe(false);
    await db.delete(users).where(eq(users.id, 'u-t5'));
  });

  it('readHealth: ok after good beat, stale after 26h, never-run is not ok', async () => {
    expect((await readHealth(new Date(), db)).ok).toBe(false);
    await beat('scrape', { ok: true, durationMs: 10 }, db);
    expect((await readHealth(new Date(), db)).ok).toBe(true);
    expect((await readHealth(new Date(Date.now() + 27 * 3600_000), db)).ok).toBe(false);
    await beat('scrape', { ok: false, error: 'x', durationMs: 1 }, db);
    const h = await readHealth(new Date(), db);
    expect(h.ok).toBe(false);
    expect(h.checks.scrape.lastOkAt).not.toBeNull();
    void heartbeats;
  });
});
