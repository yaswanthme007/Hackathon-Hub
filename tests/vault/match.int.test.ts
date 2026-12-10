import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { eq, like } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';
import { computeMatches, computeMatchesForPending, matchText } from '@/lib/vault/match';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);
const P = `mt${Date.now().toString(36)}-`;

describe.skipIf(!url)('similar winners matching (test branch)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const db = drizzle(neon(url!), { schema });
  const { listings, pastProjects, psMatches } = schema;
  const proj = (id: string, o: Partial<typeof pastProjects.$inferInsert>) => ({
    uid: P + id, origin: 'vault' as const, title: 'Proj ' + id, ...o,
  });
  const mk = async (id: string, o: Partial<typeof listings.$inferInsert> = {}) =>
    (await db.insert(listings).values({
      source: 'manual', externalId: P + id, url: `https://example.com/${P}${id}`, title: 'Hack ' + id, ...o,
    }).returning())[0];
  const rowsFor = (listingId: string) => db.select().from(psMatches).where(eq(psMatches.listingId, listingId));
  const clean = async () => {
    await db.delete(listings).where(like(listings.externalId, `${P}%`));
    await db.delete(pastProjects).where(like(pastProjects.uid, `${P}%`));
  };

  beforeAll(async () => {
    await clean();
    await db.insert(pastProjects).values([
      proj('health', { title: 'Zyxqmed AI diagnosis', tagline: 'zyxqmed machine learning for patient health', tags: ['ai', 'healthcare'], domain: 'healthtech', place: 2 }),
      proj('farm', { title: 'Zyxqmed tractor tracker', tagline: 'zyxqmed irrigation scheduling', tags: ['iot'], domain: 'agritech', place: 1 }),
      proj('suspect', { title: 'Zyxqmed health coach', tagline: 'zyxqmed health ai', tags: ['ai', 'healthcare'], domain: 'healthtech', place: 1, suspectPlace: true }),
    ]);
  });
  afterAll(clean);

  it('AI-health listing ranks the health winner above an unrelated one; suspect below genuine, not hidden', async () => {
    const l = await mk('ai', { title: 'Zyxqmed AI health hack', description: 'zyxqmed ai for patient health care', tags: ['ai', 'healthcare'], domains: ['healthtech'] });
    expect(await computeMatches(l.id, db)).toBeGreaterThanOrEqual(3);
    const rows = (await rowsFor(l.id)).sort((a, b) => a.rank - b.rank);
    const byUid = new Map((await db.select().from(pastProjects).where(like(pastProjects.uid, `${P}%`))).map((p) => [p.id, p.uid]));
    const order = rows.map((r) => byUid.get(r.pastProjectId)).filter(Boolean);
    expect(order.indexOf(P + 'health')).toBeLessThan(order.indexOf(P + 'farm'));
    expect(order.indexOf(P + 'suspect')).toBeGreaterThan(order.indexOf(P + 'farm'));
    expect(order).toContain(P + 'suspect');
  });

  it('rerun replaces, not duplicates', async () => {
    const l = await mk('rerun', { description: 'zyxqmed health ai', tags: ['ai'] });
    const n = await computeMatches(l.id, db);
    await computeMatches(l.id, db);
    expect(await rowsFor(l.id)).toHaveLength(n);
  });

  it('empty listing text yields no rows and does not throw', async () => {
    const l = await mk('empty', { title: 'Hackathon' });
    expect(await computeMatches(l.id, db)).toBe(0);
    expect(await rowsFor(l.id)).toHaveLength(0);
    expect(await matchText('   ', [], 12, db)).toEqual([]);
  });

  it('matchText finds by free text', async () => {
    const m = await matchText('zyxqmed patient health diagnosis', [], 12, db);
    expect(m[0].project.uid).toBe(P + 'health');
  });

  it('pending picks listings without matches', async () => {
    const l = await mk('pending', { description: 'zyxqmed irrigation', tags: ['iot'], contentHash: 'h1' });
    const z = await mk('pendzero', { description: 'qqqnomatchwordqqq', contentHash: 'z1' });
    const opts = { externalIdPrefix: P };
    expect(await computeMatchesForPending(500, db, opts)).toBeGreaterThanOrEqual(2);
    expect((await rowsFor(l.id)).length).toBeGreaterThan(0);
    expect(await rowsFor(z.id)).toHaveLength(0);
    // matched + zero-match listings are skipped next run
    expect(await computeMatchesForPending(500, db, opts)).toBe(0);
    // content change picks it up again
    await db.update(listings).set({ contentHash: 'h2' }).where(eq(listings.id, l.id));
    expect(await computeMatchesForPending(500, db, opts)).toBe(1);
    expect(await computeMatchesForPending(500, db, opts)).toBe(0);
  });

  it('deadline stops the pending loop', async () => {
    await mk('dl1', { description: 'zyxqmed one', contentHash: 'd1' });
    await mk('dl2', { description: 'zyxqmed two', contentHash: 'd2' });
    expect(await computeMatchesForPending(500, db, { externalIdPrefix: P + 'dl', deadlineMs: -1 })).toBe(0);
  });

  it('best candidate survives a small candidate cap', async () => {
    await db.insert(pastProjects).values([
      ...Array.from({ length: 6 }, (_, i) => proj('cap' + i, { title: 'Quxcap filler ' + i, tagline: 'quxcap' })),
      proj('capbest', { title: 'Quxcap quxcap quxcap', tagline: 'quxcap quxcap quxcap quxcap', tags: ['quxcap'] }),
    ]);
    const m = await matchText('quxcap', [], 1, db, 3);
    expect(m[0].project.uid).toBe(P + 'capbest');
  });
});
