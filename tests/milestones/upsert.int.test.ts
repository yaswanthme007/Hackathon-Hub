import { describe, it, expect, afterAll } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { and, eq, inArray } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';
import { upsertListings } from '@/lib/jobs/upsert';
import type { ListingInput } from '@/lib/listings/types';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);
const DAY = 86_400_000;

describe.skipIf(!url)('milestone sync in upsert', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const db = drizzle(neon(url!), { schema });
  const { listings, listingChanges, milestones } = schema;
  const tag = `a2-${Date.now()}`;
  const ids = [1, 2, 3, 4, 5, 6].map((n) => `${tag}-${n}`);
  const row = (id: string, o: Partial<ListingInput> = {}): ListingInput => ({
    source: 'devpost', externalId: id, url: `https://example.com/${id}`, title: 'T', description: null,
    imageUrl: null, organizer: null, prizeText: null, tags: [], mode: 'online', location: null, city: null,
    country: null, participants: 0, registrationDeadline: null, startsAt: null, endsAt: null,
    winnersAnnounced: null, ...o,
  });
  const lid = async (ext: string) =>
    (await db.select().from(listings).where(and(eq(listings.source, 'devpost'), eq(listings.externalId, ext))))[0].id;

  afterAll(async () => {
    await db.delete(listings).where(and(eq(listings.source, 'devpost'), inArray(listings.externalId, ids)));
  });

  it('creates milestones and moves them with one linked change', async () => {
    const d = new Date('2031-03-10T00:00:00Z');
    await upsertListings([row(ids[0], { registrationDeadline: d })], db);
    const id = await lid(ids[0]);
    let ms = await db.select().from(milestones).where(eq(milestones.listingId, id));
    expect(ms).toHaveLength(1);
    expect(ms[0]).toMatchObject({ externalKey: 'reg', kind: 'registration', userId: null, origin: 'scraped' });

    await upsertListings([row(ids[0], { registrationDeadline: new Date(d.getTime() + 2 * DAY), endsAt: new Date(d.getTime() + 9 * DAY) })], db);
    ms = await db.select().from(milestones).where(eq(milestones.listingId, id));
    expect(ms.map((m) => m.externalKey).sort()).toEqual(['reg', 'sub']);
    const reg = ms.find((m) => m.externalKey === 'reg')!;
    expect(reg.dueAt.getTime()).toBe(d.getTime() + 2 * DAY);
    const ch = await db.select().from(listingChanges).where(eq(listingChanges.listingId, id));
    const moved = ch.filter((c) => c.kind === 'deadline_moved');
    expect(moved).toHaveLength(1);
    expect(moved[0].milestoneId).toBe(reg.id);
  });

  it('keeps milestone when source date becomes null; ignores <5min moves', async () => {
    const d = new Date('2031-04-10T00:00:00Z');
    await upsertListings([row(ids[1], { registrationDeadline: d })], db);
    await upsertListings([row(ids[1], { registrationDeadline: new Date(d.getTime() + 60_000) })], db);
    await upsertListings([row(ids[1], { registrationDeadline: null })], db);
    const id = await lid(ids[1]);
    const ms = await db.select().from(milestones).where(eq(milestones.listingId, id));
    expect(ms).toHaveLength(1);
    expect(ms[0].dueAt.getTime()).toBe(d.getTime());
    expect(await db.select().from(listingChanges).where(eq(listingChanges.listingId, id))).toHaveLength(0);
  });

  it('records results_posted when winners flag flips', async () => {
    await upsertListings([row(ids[2], { winnersAnnounced: false })], db);
    await upsertListings([row(ids[2], { winnersAnnounced: true })], db);
    const ch = await db.select().from(listingChanges).where(eq(listingChanges.listingId, await lid(ids[2])));
    expect(ch.filter((c) => c.kind === 'results_posted')).toHaveLength(1);
  });

  it('identical re-upsert: no changes, no duplicate milestones', async () => {
    const r = row(ids[3], { registrationDeadline: new Date('2031-05-01T00:00:00Z'), endsAt: new Date('2031-05-05T00:00:00Z') });
    await upsertListings([r], db);
    const out = await upsertListings([r], db);
    expect(out.changes).toBe(0);
    const id = await lid(ids[3]);
    expect(await db.select().from(milestones).where(eq(milestones.listingId, id))).toHaveLength(2);
    expect(await db.select().from(listingChanges).where(eq(listingChanges.listingId, id))).toHaveLength(0);
  });

  it('winners true on first insert writes no results_posted', async () => {
    await upsertListings([row(ids[4], { winnersAnnounced: true })], db);
    expect(await db.select().from(listingChanges).where(eq(listingChanges.listingId, await lid(ids[4])))).toHaveLength(0);
  });

  it('ends_at move updates sub milestone with one linked change', async () => {
    const e = new Date('2031-06-05T00:00:00Z');
    await upsertListings([row(ids[5], { endsAt: e })], db);
    await upsertListings([row(ids[5], { endsAt: new Date(e.getTime() + 3 * DAY) })], db);
    const id = await lid(ids[5]);
    const [sub] = await db.select().from(milestones).where(and(eq(milestones.listingId, id), eq(milestones.externalKey, 'sub')));
    expect(sub.dueAt.getTime()).toBe(e.getTime() + 3 * DAY);
    const ch = await db.select().from(listingChanges).where(eq(listingChanges.listingId, id));
    expect(ch).toHaveLength(1);
    expect(ch[0]).toMatchObject({ kind: 'deadline_moved', milestoneId: sub.id });
  });
});
