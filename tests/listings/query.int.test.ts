import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { inArray, like } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';
import { listListings } from '@/lib/listings/query';
import { listListingsQuerySchema } from '@/lib/listings/query';

const url = process.env.TEST_DATABASE_URL;
const unsafe =
  !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);

const P = 't7q-';
const DAY = 86_400_000;
const q = (o: Record<string, unknown> = {}) => listListingsQuerySchema.parse({ show: 'all', ...o });

describe.skipIf(!url)('listListings (test branch)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const db = drizzle(neon(url!), { schema });
  const { listings, users } = schema;
  const userA = P + 'userA';
  const userB = P + 'userB';
  const now = Date.now();
  const d = (ms: number) => new Date(now + ms);

  const row = (id: string, o: Partial<schema.NewListing>): schema.NewListing => ({
    source: 'devpost', externalId: P + id, url: 'https://x/' + id, title: 'Plain ' + id, ...o,
  });

  const titles = async (o: Record<string, unknown>, uid: string | null = null) => {
    const r = await listListings(q({ ...o }), uid, db);
    return r.items.filter((i) => i.url.startsWith('https://x/')).map((i) => i.title);
  };

  async function clean() {
    await db.delete(listings).where(like(listings.externalId, P + '%'));
    await db.delete(users).where(inArray(users.id, [userA, userB]));
  }

  beforeAll(async () => {
    await clean();
    await db.insert(users).values([{ id: userA }, { id: userB }]);
    await db.insert(listings).values([
      row('1', { title: 'Quantum Agents Hack', mode: 'online', tags: ['ai'], registrationDeadline: d(2 * DAY), endsAt: d(10 * DAY), participants: 10, prizeUsd: 500 }),
      row('2', { title: 'Zebra Fest', mode: 'offline', registrationDeadline: d(20 * DAY), endsAt: d(30 * DAY), participants: 50, prizeUsd: 100 }),
      row('3', { title: 'Hybrid Jam', mode: 'hybrid', registrationDeadline: null, endsAt: null, participants: 5 }),
      row('4', { title: 'Old Ended Hack', mode: 'online', endsAt: d(-DAY), registrationDeadline: d(-5 * DAY) }),
      row('5', { title: 'Other Manual', source: 'manual', createdBy: userB, mode: 'online' }),
      row('6', { title: 'Own Manual', source: 'manual', createdBy: userA, mode: 'online', description: 'AI & ML! it\'s 100%_ great' }),
    ]);
  });
  afterAll(clean);

  it('hostile search strings never throw', async () => {
    for (const s of ['AI & ML!', "it's", '100%_', ':*', '"unbalanced', 'a"b', String.fromCharCode(92), '()|!'])
      await expect(listListings(q({ search: s }), null, db)).resolves.toBeDefined();
  });

  it('FTS finds title row', async () => {
    expect(await titles({ search: 'quantum' })).toEqual(['Quantum Agents Hack']);
  });

  it('short search uses ILIKE with escaped wildcards', async () => {
    expect(await titles({ search: 'Ze' })).toEqual(['Zebra Fest']);
    expect(await titles({ search: '%' })).toEqual([]);
    expect(await titles({ search: '_' })).toEqual([]);
  });

  it('hides ended, keeps null ends_at', async () => {
    const t = await titles({});
    expect(t).not.toContain('Old Ended Hack');
    expect(t).toContain('Hybrid Jam');
  });

  it('sort=deadline puts null deadlines last', async () => {
    const t = await titles({ sort: 'deadline' });
    expect(t.indexOf('Quantum Agents Hack')).toBeLessThan(t.indexOf('Zebra Fest'));
    expect(t.indexOf('Zebra Fest')).toBeLessThan(t.indexOf('Hybrid Jam'));
  });

  it('deadline=week excludes null deadlines', async () => {
    expect(await titles({ deadline: 'week' })).toEqual(['Quantum Agents Hack']);
  });

  it('mode=offline includes hybrid', async () => {
    expect((await titles({ mode: 'offline' })).sort()).toEqual(['Hybrid Jam', 'Zebra Fest']);
  });

  it('manual visibility', async () => {
    expect(await titles({}, null)).not.toContain('Own Manual');
    expect(await titles({}, userA)).toContain('Own Manual');
    expect(await titles({}, userA)).not.toContain('Other Manual');
  });

  it('by default shows only open, valuable, non-duplicate listings, best first', async () => {
    const worth = (o = {}) => titles({ show: 'worth', ...o });
    const [keep] = await db.insert(listings).values([
      row('v1', { title: 'Top Cash', valueTier: 'top', valueScore: 80, valueReasons: [{ kind: 'cash', label: 'x' }], mode: 'offline', city: 'Bangalore' }),
      row('v2', { title: 'Good Job', valueTier: 'good', valueScore: 40, valueReasons: [{ kind: 'career', label: 'x' }], mode: 'online' }),
      row('v3', { title: 'Closed Cash', valueTier: 'top', valueScore: 90, registrationDeadline: d(-DAY), endsAt: d(DAY) }),
    ]).returning({ id: listings.id });
    await db.insert(listings).values(row('v4', { title: 'Copy Of Top', valueTier: 'top', valueScore: 80, dupOf: keep.id }));
    expect(await worth()).toEqual(['Top Cash', 'Good Job']);
    expect(await worth({ reason: 'career' })).toEqual(['Good Job']);
    expect(await worth({ place: 'bengaluru' })).toEqual(['Top Cash']);
    expect(await worth({ place: 'online' })).toEqual(['Good Job']);
    const r = await listListings(q({ show: 'worth' }), null, db);
    expect(r.items[0]).not.toHaveProperty('detail');
    expect(r.items[0]).not.toHaveProperty('createdBy');
  });

  it('tag filter and pagination metadata', async () => {
    expect(await titles({ tag: 'ai' })).toEqual(['Quantum Agents Hack']);
    const r = await listListings(q({}), null, db);
    expect(r.page).toBe(1);
    expect(r.limit).toBe(24);
    expect(r.total).toBeGreaterThanOrEqual(3);
  });
});
