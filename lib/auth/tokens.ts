import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { db as defaultDb } from '@/lib/db';
import { apiTokens } from '@/lib/db/schema';

export const TOKEN_PREFIX = 'hh_';
export const LAST_USED_THROTTLE_MS = 5 * 60_000;

type Db = typeof defaultDb;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** 'hh_' + 32 random bytes (base64url). Plaintext is shown to the owner exactly once. */
export function generateToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString('base64url');
}

/** Extracts a well-formed hh_ bearer token from a request, else null. */
export function bearerToken(req: Request): string | null {
  const m = /^Bearer\s+(hh_[A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization')?.trim() ?? '');
  return m ? m[1] : null;
}

export async function createToken(userId: string, name: string, db: Db = defaultDb) {
  const token = generateToken();
  const [row] = await db
    .insert(apiTokens)
    .values({ userId, name, tokenHash: hashToken(token) })
    .returning({ id: apiTokens.id });
  return { id: row.id, token };
}

export async function listTokens(userId: string, db: Db = defaultDb) {
  return db
    .select({ id: apiTokens.id, name: apiTokens.name, lastUsedAt: apiTokens.lastUsedAt })
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId))
    .orderBy(apiTokens.createdAt);
}

/** Revoke = delete the row; a deleted token can never authenticate. */
export async function revokeToken(userId: string, id: string, db: Db = defaultDb): Promise<boolean> {
  const rows = await db
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId)))
    .returning({ id: apiTokens.id });
  return rows.length > 0;
}

/** Resolves a plaintext token to its owner's user id, or null. Never logs the token. */
export async function verifyToken(token: string, db: Db = defaultDb): Promise<string | null> {
  const hash = hashToken(token);
  const [row] = await db
    .select({ id: apiTokens.id, userId: apiTokens.userId, tokenHash: apiTokens.tokenHash })
    .from(apiTokens)
    .where(eq(apiTokens.tokenHash, hash))
    .limit(1);
  if (!row) return null;
  const a = Buffer.from(row.tokenHash, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  // at most one write per 5 minutes
  await db
    .update(apiTokens)
    .set({ lastUsedAt: sql`now()` })
    .where(
      and(
        eq(apiTokens.id, row.id),
        or(isNull(apiTokens.lastUsedAt), lt(apiTokens.lastUsedAt, new Date(Date.now() - LAST_USED_THROTTLE_MS))),
      ),
    );
  return row.userId;
}
