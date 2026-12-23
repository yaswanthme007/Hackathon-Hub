import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { eq } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);

describe.skipIf(!url)('personal access tokens (test branch)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const db = drizzle(neon(url!), { schema });
  const { users, apiTokens } = schema;
  const uid = 'u-a7';
  const uid2 = 'u-a7b';

  beforeAll(async () => {
    for (const id of [uid, uid2])
      await db.insert(users).values({ id, email: `${id}@example.test` }).onConflictDoNothing();
  });
  afterAll(async () => {
    for (const id of [uid, uid2]) await db.delete(users).where(eq(users.id, id));
  });

  it('create stores only the hash; list omits it; verify works; last_used throttled; revoke -> null', async () => {
    const { createToken, listTokens, verifyToken, revokeToken, hashToken } = await import('@/lib/auth/tokens');
    const { id, token } = await createToken(uid, 'nofi', db as never);
    const [row] = await db.select().from(apiTokens).where(eq(apiTokens.id, id));
    expect(row.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);

    const list = await listTokens(uid, db as never);
    expect(Object.keys(list[0]).sort()).toEqual(['id', 'lastUsedAt', 'name']);

    expect(await verifyToken(token, db as never)).toBe(uid);
    const [a] = await db.select().from(apiTokens).where(eq(apiTokens.id, id));
    expect(a.lastUsedAt).not.toBeNull();
    await verifyToken(token, db as never);
    const [b] = await db.select().from(apiTokens).where(eq(apiTokens.id, id));
    expect(b.lastUsedAt!.getTime()).toBe(a.lastUsedAt!.getTime());

    expect(await verifyToken('hh_' + 'A'.repeat(43), db as never)).toBeNull();
    expect(await revokeToken(uid2, id, db as never)).toBe(false); // other user cannot revoke
    expect(await revokeToken(uid, id, db as never)).toBe(true);
    expect(await verifyToken(token, db as never)).toBeNull();
  });

  it('valid bearer authorizes GET /api/me/listings; revoked -> 401', async () => {
    const { createToken, revokeToken } = await import('@/lib/auth/tokens');
    vi.resetModules();
    vi.doMock('@/lib/auth', () => ({ auth: async () => null }));
    vi.doMock('@/lib/db', () => ({ db }));
    const { GET } = await import('@/app/api/me/listings/route');
    const { id, token } = await createToken(uid, 'nofi2', db as never);
    const mk = () => new Request('http://x/api/me/listings', { headers: { authorization: `Bearer ${token}` } });
    vi.stubEnv('ALLOWED_EMAILS', `${uid}@example.test`);
    expect((await GET(mk())).status).toBe(200);
    vi.stubEnv('ALLOWED_EMAILS', 'someone-else@example.test'); // owner taken off the list
    expect((await GET(mk())).status).toBe(401);
    vi.stubEnv('ALLOWED_EMAILS', `${uid}@example.test`);
    await revokeToken(uid, id, db as never);
    expect((await GET(mk())).status).toBe(401);
    vi.unstubAllEnvs();
    vi.doUnmock('@/lib/db');
    vi.doUnmock('@/lib/auth');
  });
});
