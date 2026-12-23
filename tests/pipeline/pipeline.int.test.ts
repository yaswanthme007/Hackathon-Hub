import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { neon } from '@neondatabase/serverless';

const url = process.env.TEST_DATABASE_URL;
if (url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED)) {
  throw new Error('TEST_DATABASE_URL must not equal a production database URL');
}

const authMock = vi.fn();
vi.mock('@/lib/auth', () => ({ auth: () => authMock() }));

describe.skipIf(!url)('pipeline (test branch)', () => {
  const sql = neon(url!);
  const A = `t8-a-${crypto.randomUUID()}`;
  const B = `t8-b-${crypto.randomUUID()}`;
  const scrapedExt = `t8-${crypto.randomUUID()}`;
  let L: string;
  let q: typeof import('@/lib/pipeline/queries');

  beforeAll(async () => {
    process.env.DATABASE_URL = url; // point the db client at the test branch
    q = await import('@/lib/pipeline/queries');
    await sql`insert into "user" (id, email) values (${A}, ${A + '@t.test'}), (${B}, ${B + '@t.test'})`;
    const rows = await sql`insert into listings (source, external_id, url, title)
      values ('unstop', ${scrapedExt}, 'https://unstop.com/hackathons/x', 'Scraped') returning id`;
    L = rows[0].id;
  });

  afterAll(async () => {
    await sql`delete from listings where created_by in (${A}, ${B}) or external_id = ${scrapedExt}`;
    await sql`delete from "user" where id in (${A}, ${B})`; // cascades user_listings
  });

  it('isolates pipelines between users', async () => {
    expect(await q.setStage(A, L, 'applied')).toBe('ok');
    const pa = await q.getPipeline(A);
    expect(pa.items.map((i) => i.listing.id)).toContain(L);
    expect(pa.stats.applied).toBe(1);
    expect(pa.stats.total).toBe(1);
    expect((await q.getPipeline(B)).items).toHaveLength(0);
    expect(await q.patchPipelineItem(B, L, { notes: 'x' })).toBe('not_found');
    expect(await q.patchPipelineItem(A, L, { notes: 'mine', muted: true })).toBe('ok');
    expect(await q.patchPipelineItem(A, 'not-a-uuid', {})).toBe('not_found');
  });

  it('manual listings are private to the creator', async () => {
    const { listingId, linkedExisting } = await q.createManualListing(A, { title: 'Mine', url: 'https://example.org/h' });
    expect(linkedExisting).toBe(false);
    expect((await q.getPipeline(A)).items.some((i) => i.listing.id === listingId && i.stage === 'applied')).toBe(true);
    expect(await q.setStage(B, listingId, 'saved')).toBe('not_found');
    expect(await q.deleteManualListing(B, listingId)).toBe('not_found');
    expect(await q.updateManualListing(B, listingId, { title: 'hax' })).toBe('not_found');
    expect(await q.updateManualListing(A, listingId, { title: 'Renamed' })).toBe('ok');
    expect(await q.deleteManualListing(A, listingId)).toBe('ok');
  });

  it('a hackathon added by hand gets dates, and editing moves them in place', async () => {
    const [d1, d2] = ['2030-01-05T10:00:00.000Z', '2030-01-09T10:00:00.000Z'];
    const { listingId } = await q.createManualListing(A, { title: 'By hand', registrationDeadline: d1 });
    const dates = () => sql`select id, external_key, due_at from milestones where listing_id = ${listingId} order by due_at`;
    const [first] = await dates();
    expect(first.external_key).toBe('reg');
    expect((await q.getPipeline(A)).items.find((i) => i.listing.id === listingId)?.next).toEqual({ name: 'Registration closes', dueAt: d1 });
    await q.updateManualListing(A, listingId, { registrationDeadline: d2, endsAt: d2 });
    const moved = await dates();
    expect(moved).toHaveLength(2);
    expect(moved.find((m) => m.external_key === 'reg')?.id).toBe(first.id);
    await q.updateManualListing(A, listingId, { registrationDeadline: null });
    expect((await dates()).map((m) => m.external_key)).toEqual(['sub']);
    await q.deleteManualListing(A, listingId);
  });

  it('links to an existing scraped listing by normalized url', async () => {
    const before = await sql`select count(*)::int as n from listings`;
    const r = await q.createManualListing(B, { title: 'dup', url: 'https://Unstop.com/hackathons/x/?utm=1' });
    expect(r).toEqual({ listingId: L, linkedExisting: true });
    const after = await sql`select count(*)::int as n from listings`;
    expect(after[0].n).toBe(before[0].n);
    expect((await q.getPipeline(B)).items[0].stage).toBe('applied');
  });

  it('link path never downgrades a later stage', async () => {
    expect(await q.setStage(B, L, 'accepted')).toBe('ok');
    const r2 = await q.createManualListing(B, { title: 'dup', url: 'HTTPS://UNSTOP.com/hackathons/x/?q=1', stage: 'applied' });
    expect(r2).toEqual({ listingId: L, linkedExisting: true });
    const item = (await q.getPipeline(B)).items.find((i) => i.listing.id === L);
    expect(item?.stage).toBe('accepted');
    await q.setStage(B, L, 'applied');
  });

  it('removeFromPipeline', async () => {
    expect(await q.removeFromPipeline(B, L)).toBe('ok');
    expect(await q.removeFromPipeline(B, L)).toBe('not_found');
  });

  it('stores manual urls raw (trimmed), create + update', async () => {
    const { listingId } = await q.createManualListing(A, { title: 'N', url: '  https://Example.ORG/Path/?utm=1#frag ' });
    const r1 = await sql`select url from listings where id = ${listingId}`;
    expect(r1[0].url).toBe('https://Example.ORG/Path/?utm=1#frag');
    expect(await q.updateManualListing(A, listingId, { url: 'https://Foo.com/x/?a=b' })).toBe('ok');
    const r2 = await sql`select url from listings where id = ${listingId}`;
    expect(r2[0].url).toBe('https://Foo.com/x/?a=b');
    await q.deleteManualListing(A, listingId);
    const { listingId: n } = await q.createManualListing(A, { title: 'No url' });
    const r3 = await sql`select url from listings where id = ${n}`;
    expect(r3[0].url).toBe(`manual:${n}`);
    await q.deleteManualListing(A, n);
  });
});

describe('pipeline routes (no db)', () => {
  it('unauthenticated GET /api/me/listings -> 401', async () => {
    authMock.mockResolvedValue(null);
    const { GET } = await import('@/app/api/me/listings/route');
    expect((await GET(new Request('http://localhost/api/me/listings'))).status).toBe(401);
  });
});
