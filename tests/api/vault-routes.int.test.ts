import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { and, eq, like } from 'drizzle-orm';

const url = process.env.TEST_DATABASE_URL;
if (url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED)) {
  throw new Error('TEST_DATABASE_URL must not equal a production database URL');
}
if (url) process.env.DATABASE_URL = url; // lib/db binds to the test branch only

const requireUserId = vi.fn();
vi.mock('@/lib/auth/require', () => ({ requireUserId: () => requireUserId() }));

const P = `vr${Date.now().toString(36)}-`;
const U1 = P + 'u1';
const U2 = P + 'u2';

describe.skipIf(!url)('vault routes (test branch)', () => {
  let db: typeof import('@/lib/db').db;
  let s: typeof import('@/lib/db/schema');
  let ids: { scraped: string; mine: string; empty: string };

  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
  const post = async (text: string) => {
    const { POST } = await import('@/app/api/match/route');
    return POST(new Request('http://localhost/api/match', { method: 'POST', body: JSON.stringify({ text }) }));
  };
  const clean = async () => {
    await db.delete(s.listings).where(like(s.listings.externalId, `${P}%`));
    await db.delete(s.pastProjects).where(like(s.pastProjects.uid, `${P}%`));
    await db.delete(s.users).where(like(s.users.id, `${P}%`));
  };

  beforeAll(async () => {
    db = (await import('@/lib/db')).db;
    s = await import('@/lib/db/schema');
    void neon;
    await clean();
    await db.insert(s.users).values([{ id: U1, email: `${U1}@example.com` }, { id: U2, email: `${U2}@example.com` }] as never);
    const mk = async (id: string, o: Partial<typeof s.listings.$inferInsert>) =>
      (await db.insert(s.listings).values({ source: 'devpost', externalId: P + id, url: `https://example.com/${P}${id}`, title: 'Hack ' + id, ...o }).returning())[0].id;
    ids = {
      scraped: await mk('scraped', {}),
      mine: await mk('mine', { source: 'manual', createdBy: U1 }),
      empty: await mk('empty', {}),
    };
    const pp = await db.insert(s.pastProjects).values([
      { uid: P + 'a', origin: 'vault', title: 'Qzxv alpha', company: P + 'acme', year: 2023, place: 1, tags: ['qzxvtag'] },
      { uid: P + 'b', origin: 'vault', title: 'Qzxv beta', company: P + 'acme', year: 2022, place: 2, tags: ['qzxvtag'] },
      { uid: P + 'c', origin: 'vault', title: 'Qzxv gamma', company: P + 'other', year: 2023, place: 3, tags: [] },
    ]).returning();
    await db.insert(s.psMatches).values([
      { listingId: ids.scraped, pastProjectId: pp[0].id, score: 0.5, rank: 2 },
      { listingId: ids.scraped, pastProjectId: pp[1].id, score: 0.9, rank: 1 },
    ]);
  });
  afterAll(async () => { if (db) await clean(); });

  it('listing detail: unknown 404, other user manual 404, anonymous sees scraped, no internals', async () => {
    const { GET } = await import('@/app/api/listings/[id]/route');
    requireUserId.mockResolvedValue(U1);
    expect((await GET(new Request('http://x'), ctx(randomUUID()))).status).toBe(404);
    const own = await GET(new Request('http://x'), ctx(ids.mine));
    expect(own.status).toBe(200);
    requireUserId.mockResolvedValue(U2);
    expect((await GET(new Request('http://x'), ctx(ids.mine))).status).toBe(404);
    requireUserId.mockResolvedValue(null);
    expect((await GET(new Request('http://x'), ctx(ids.mine))).status).toBe(404);
    const res = await GET(new Request('http://x'), ctx(ids.scraped));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tracked).toBeNull();
    expect(body.listing).not.toHaveProperty('createdBy');
    expect(body.listing).not.toHaveProperty('search');
    expect(body.listing).not.toHaveProperty('contentHash');
  });

  it('winners: ordered by score desc; no matches -> 200 []; other manual -> 404', async () => {
    const { GET } = await import('@/app/api/listings/[id]/winners/route');
    requireUserId.mockResolvedValue(U2);
    const res = await GET(new Request('http://x'), ctx(ids.scraped));
    const cards = await res.json();
    expect(cards.map((c: { uid: string }) => c.uid)).toEqual([P + 'b', P + 'a']);
    expect(cards[0]).toMatchObject({ suspectPlace: false, score: 0.9 });
    const empty = await GET(new Request('http://x'), ctx(ids.empty));
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual([]);
    expect((await GET(new Request('http://x'), ctx(ids.mine))).status).toBe(404);
  });

  it('projects: filter by company + year; uid detail; unknown 404', async () => {
    const { GET } = await import('@/app/api/projects/route');
    const res = await GET(new NextRequest(`http://localhost/api/projects?company=${P}acme&year=2023`));
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.items[0].uid).toBe(P + 'a');
    const { GET: one } = await import('@/app/api/projects/[uid]/route');
    expect((await one(new Request('http://x'), { params: Promise.resolve({ uid: P + 'a' }) })).status).toBe(200);
    expect((await one(new Request('http://x'), { params: Promise.resolve({ uid: P + 'nope' }) })).status).toBe(404);
  });

  it('match: 10 succeed, 11th is 429 with Retry-After; only successes counted', async () => {
    requireUserId.mockResolvedValue(U1);
    for (let i = 0; i < 10; i++) expect((await post('qzxv hackathon project')).status).toBe(200);
    const res = await post('qzxv hackathon project');
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
    const rows = await db.select().from(s.matchRequests).where(and(eq(s.matchRequests.userId, U1)));
    expect(rows).toHaveLength(10);
  });
});
