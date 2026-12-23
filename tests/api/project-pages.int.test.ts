import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { eq, like } from 'drizzle-orm';

const url = process.env.TEST_DATABASE_URL;
if (url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED)) {
  throw new Error('TEST_DATABASE_URL must not equal a production database URL');
}
if (url) process.env.DATABASE_URL = url;

const requireUserId = vi.fn();
vi.mock('@/lib/auth/require', () => ({ requireUserId: () => requireUserId() }));

const P = `pp${Date.now().toString(36)}`;

describe.skipIf(!url)('projects on a hackathon page', () => {
  let db: typeof import('@/lib/db').db;
  let s: typeof import('@/lib/db/schema');
  let q: typeof import('@/lib/vault/queries');
  let id: string;
  let mine: string;
  const Org = `Zorg${P}`; // a company nobody else has
  const clean = async () => {
    await db.delete(s.listings).where(like(s.listings.externalId, `${P}%`));
    await db.delete(s.pastProjects).where(like(s.pastProjects.uid, `${P}%`));
    await db.delete(s.users).where(like(s.users.id, `${P}%`));
  };
  const get = async (listing: string, query = '') => {
    const { GET } = await import('@/app/api/listings/[id]/projects/route');
    return GET(new NextRequest(`http://x/api?${query}`), { params: Promise.resolve({ id: listing }) });
  };

  beforeAll(async () => {
    db = (await import('@/lib/db')).db;
    s = await import('@/lib/db/schema');
    q = await import('@/lib/vault/queries');
    await clean();
    await db.insert(s.users).values({ id: `${P}-u`, email: `${P}@example.com` } as never);
    const mk = async (x: string, o: object) => (await db.insert(s.listings).values({ source: 'devpost', externalId: P + x, url: `https://${P}.devpost.com/`, title: `${Org}fest 2026`, organizer: Org, description: 'quuxbots for farms', ...o }).returning())[0].id;
    id = await mk('a', {});
    mine = await mk('m', { source: 'manual', createdBy: `${P}-u` });
    const row = (x: string, o: object) => ({ uid: `${P}-${x}`, origin: 'vault' as const, title: `Quuxbot ${x}`, company: 'Other Co', hackathonName: `Unrelated ${P}`, ...o });
    await db.insert(s.pastProjects).values([
      row('else', { place: 1 }),
      row('org', { company: Org, hackathonName: `Some Contest ${P}`, place: 2 }),
      row('orgbad', { company: Org, hackathonName: `Some Contest ${P}`, place: 1, verified: 'unconfirmed' }),
      row('orgfar', { company: Org, hackathonName: `Some Contest ${P}`, place: 1, title: 'Nothing alike' }),
      row('edition', { company: Org, hackathonName: `${Org}fest 2024` }),
      row('same', { hackathonName: `Renamed ${P}`, hackathonUrl: `https://${P}.devpost.com/` }),
      row('read', { github: 'https://github.com/a/b', story: null }),
    ]);
  });
  afterAll(async () => { if (db) await clean(); });

  it('without words: this event, earlier editions, then the organiser by topic; unchecked rows last', async () => {
    requireUserId.mockResolvedValue(null);
    const body = await (await get(id)).json();
    expect(body.items.map((p: { uid: string }) => p.uid.split('-')[1])).toEqual(['same', 'edition', 'org', 'orgfar', 'orgbad']);
    expect(body.items.map((p: { from: string }) => p.from)).toEqual(['same', 'edition', 'organiser', 'organiser', 'organiser']);
    expect(body).toMatchObject({ total: 5, company: Org });
    expect(body.items[0]).not.toHaveProperty('story');
  });
  it('with words: searches every project, related ones first', async () => {
    const body = await (await get(id, 'q=quuxbot')).json();
    expect(body.items.map((p: { uid: string }) => p.uid.split('-')[1])).toEqual(['same', 'edition', 'org', 'orgbad', 'else', 'read']);
    expect(body.items.at(-1).from).toBeNull();
    expect((await (await get(id, 'q=quuxbot&limit=2&page=2')).json()).items.map((p: { uid: string }) => p.uid.split('-')[1])).toEqual(['org', 'orgbad']);
    expect(body.loose).toBe(false);
    const some = await (await get(id, 'q=quuxbot+zzznothing')).json();
    expect(some).toMatchObject({ loose: true, total: 6 });
    expect((await (await get(id, 'q=zzznothing')).json()).total).toBe(0);
  });
  it('an organiser we know nothing about gets first places from elsewhere', async () => {
    requireUserId.mockResolvedValue(`${P}-u`);
    await db.update(s.listings).set({ title: 'Unknown Fest', organizer: 'Nobody', url: 'https://example.com/x' }).where(eq(s.listings.id, mine));
    const body = await (await get(mine)).json();
    expect(body.elsewhere).toBe(true);
    expect(body.items.length).toBeGreaterThan(0);
    for (const p of body.items) expect(p).toMatchObject({ place: 1, from: null });
    expect(body.items.map((p: { uid: string }) => p.uid)).not.toContain(`${P}-orgbad`);
  });
  it('keeps another person’s own listing private, and rejects bad input', async () => {
    requireUserId.mockResolvedValue(null);
    expect((await get(mine)).status).toBe(404);
    expect((await get('nope')).status).toBe(404);
    expect((await get(id, 'limit=999')).status).toBe(400);
    requireUserId.mockResolvedValue(`${P}-u`);
    expect((await get(mine)).status).toBe(200);
  });

  it('a write-up is fetched once, then kept; a failed fetch is tried again', async () => {
    const uid = `${P}-read`;
    const text = `# Quux\n\n${'It drives itself around a farm. '.repeat(12)}`;
    const down = vi.fn(async () => { throw new Error('offline'); });
    expect(await q.getStory(uid, down)).toBeNull();
    const up = vi.fn(async () => ({ status: 200, text }));
    const story = await q.getStory(uid, up);
    expect(story).toMatchObject({ page: 'https://github.com/a/b', blocks: [{ t: 'h' }, { t: 'p' }] });
    await q.getStory(uid, up);
    expect(up).toHaveBeenCalledTimes(1);
    // the page disappears later: what we already hold stays readable
    await db.update(s.pastProjects).set({ storyAt: new Date(0) }).where(eq(s.pastProjects.uid, uid));
    expect((await q.getStory(uid, vi.fn(async () => ({ status: 404, text: '' }))))?.blocks).toHaveLength(2);
  });
  it('the story address needs a signed-in reader and a known project', async () => {
    const { GET } = await import('@/app/api/projects/[uid]/story/route');
    const ask = (uid: string) => GET(new Request('http://x'), { params: Promise.resolve({ uid }) });
    requireUserId.mockResolvedValue(null);
    expect((await ask(`${P}-org`)).status).toBe(401);
    requireUserId.mockResolvedValue(`${P}-u`);
    expect((await ask(`${P}-nope`)).status).toBe(404);
    expect(await (await ask(`${P}-org`)).json()).toMatchObject({ project: { uid: `${P}-org` }, story: null });
  });
});
