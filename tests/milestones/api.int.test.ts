import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { neon } from '@neondatabase/serverless';

const url = process.env.TEST_DATABASE_URL;
if (url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED)) {
  throw new Error('TEST_DATABASE_URL must not equal a production database URL');
}

const current = vi.hoisted(() => ({ uid: null as string | null }));
vi.mock('@/lib/auth/require', () => ({ requireUserId: async () => current.uid }));

describe.skipIf(!url)('milestones api (test branch)', () => {
  const sql = neon(url!);
  const A = `a3-a-${crypto.randomUUID()}`;
  const B = `a3-b-${crypto.randomUUID()}`;
  const ext = `a3-${crypto.randomUUID()}`;
  let L: string;
  let sharedId: string;
  let lr: typeof import('@/app/api/me/listings/[id]/milestones/route');
  let mr: typeof import('@/app/api/me/milestones/[mid]/route');

  const json = (method: string, body?: unknown) =>
    new Request('http://x/', { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const lctx = (id: string) => ({ params: Promise.resolve({ id }) });
  const mctx = (mid: string) => ({ params: Promise.resolve({ mid }) });
  const create = async (body: unknown, uid = A) => {
    current.uid = uid;
    return lr.POST(json('POST', body), lctx(L));
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    lr = await import('@/app/api/me/listings/[id]/milestones/route');
    mr = await import('@/app/api/me/milestones/[mid]/route');
    await sql`insert into "user" (id, email) values (${A}, ${A + '@t.test'}), (${B}, ${B + '@t.test'})`;
    const rows = await sql`insert into listings (source, external_id, url, title)
      values ('unstop', ${ext}, 'https://unstop.com/hackathons/a3', 'A3') returning id`;
    L = rows[0].id;
    const m = await sql`insert into milestones (listing_id, kind, name, due_at, origin, external_key)
      values (${L}, 'round', 'Shared R1', '2030-01-02T00:00:00Z', 'scraped', 'k1') returning id`;
    sharedId = m[0].id;
  });

  afterAll(async () => {
    await sql`delete from listings where external_id = ${ext}`; // cascades milestones/done
    await sql`delete from "user" where id in (${A}, ${B})`;
  });

  it('creates, lists sorted with flags, isolates users', async () => {
    const r = await create({ kind: 'submission', name: '  PPT  ', dueAt: '2030-01-01T10:00:00+05:30' });
    expect(r.status).toBe(201);
    const { id } = await r.json();
    current.uid = A;
    const items = (await (await lr.GET(json('GET'), lctx(L))).json()).items;
    expect(items.map((i: { name: string }) => i.name)).toEqual(['PPT', 'Shared R1']);
    expect(items[0]).toMatchObject({ shared: false, done: false, origin: 'user', tz: 'Asia/Kolkata' });
    expect(items[1]).toMatchObject({ shared: true, done: false });
    current.uid = B;
    const bItems = (await (await lr.GET(json('GET'), lctx(L))).json()).items;
    expect(bItems.map((i: { name: string }) => i.name)).toEqual(['Shared R1']);
    expect((await mr.PATCH(json('PATCH', { name: 'x' }), mctx(id))).status).toBe(404);
    expect((await mr.DELETE(json('DELETE'), mctx(id))).status).toBe(404);
  });

  it('validates input and ids', async () => {
    expect((await create({ kind: 'nope', name: 'x', dueAt: '2030-01-01T00:00:00Z' })).status).toBe(400);
    expect((await create({ kind: 'round', name: '   ', dueAt: '2030-01-01T00:00:00Z' })).status).toBe(400);
    expect((await create({ kind: 'round', name: 'x', dueAt: '2030-01-01' })).status).toBe(400);
    expect((await create({ kind: 'round', name: 'x', dueAt: '2030-01-01T00:00:00Z', tz: 'Mars/Base' })).status).toBe(400);
    expect((await create({ kind: 'round', name: 'x', dueAt: '2030-01-01T00:00:00Z', tz: 'UTC' })).status).toBe(201);
    current.uid = A;
    expect((await lr.GET(json('GET'), lctx('not-a-uuid'))).status).toBe(404);
    expect((await mr.PATCH(json('PATCH', { done: true }), mctx('nope'))).status).toBe(404);
  });

  it('shared milestones: only done is allowed, toggles per user', async () => {
    current.uid = A;
    expect((await mr.PATCH(json('PATCH', { name: 'hax' }), mctx(sharedId))).status).toBe(400);
    expect((await mr.PATCH(json('PATCH', { dueAt: '2031-01-01T00:00:00Z' }), mctx(sharedId))).status).toBe(400);
    expect((await mr.DELETE(json('DELETE'), mctx(sharedId))).status).toBe(400);
    expect((await mr.PATCH(json('PATCH', { done: true }), mctx(sharedId))).status).toBe(200);
    expect((await mr.PATCH(json('PATCH', { done: true }), mctx(sharedId))).status).toBe(200);
    const done = async (uid: string) => {
      current.uid = uid;
      const items = (await (await lr.GET(json('GET'), lctx(L))).json()).items;
      return items.find((i: { id: string }) => i.id === sharedId).done;
    };
    expect(await done(A)).toBe(true);
    expect(await done(B)).toBe(false);
    current.uid = A;
    expect((await mr.PATCH(json('PATCH', { done: false }), mctx(sharedId))).status).toBe(200);
    expect(await done(A)).toBe(false);
  });

  it('own milestone: patch name/dueAt/done and delete', async () => {
    const { id } = await (await create({ kind: 'other', name: 'Mine', dueAt: '2030-03-01T00:00:00Z' })).json();
    current.uid = A;
    expect((await mr.PATCH(json('PATCH', { name: 'Renamed', dueAt: '2030-01-01T00:00:00Z', done: true }), mctx(id))).status).toBe(200);
    const items = (await (await lr.GET(json('GET'), lctx(L))).json()).items;
    const it1 = items.find((i: { id: string }) => i.id === id);
    expect(it1).toMatchObject({ name: 'Renamed', dueAt: '2030-01-01T00:00:00.000Z', done: true });
    expect((await mr.PATCH(json('PATCH', { bogus: 1 }), mctx(id))).status).toBe(400);
    expect((await mr.DELETE(json('DELETE'), mctx(id))).status).toBe(200);
    expect((await mr.DELETE(json('DELETE'), mctx(id))).status).toBe(404);
  });

  it('invisible manual listing of another user is 404', async () => {
    const m = await sql`insert into listings (source, external_id, url, title, created_by)
      values ('manual', ${'m-' + ext}, 'https://example.org/a3m', 'Priv', ${B}) returning id`;
    current.uid = A;
    expect((await lr.GET(json('GET'), lctx(m[0].id))).status).toBe(404);
    expect((await lr.POST(json('POST', { kind: 'round', name: 'x', dueAt: '2030-01-01T00:00:00Z' }), lctx(m[0].id))).status).toBe(404);
    await sql`delete from listings where id = ${m[0].id}`;
  });
});
