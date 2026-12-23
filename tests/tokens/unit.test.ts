import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/auth', () => ({ auth: vi.fn(async () => null) }));
vi.mock('@/lib/db', () => ({ db: {} }));

import { generateToken, hashToken, bearerToken } from '@/lib/auth/tokens';
import { GET as listingsGET } from '@/app/api/me/listings/route';
import { GET as tokensGET, POST as tokensPOST, DELETE as tokensDELETE } from '@/app/api/me/tokens/route';

describe('token helpers', () => {
  it('generates hh_ + 43 base64url chars, unique, hash is sha256 hex', () => {
    const a = generateToken();
    expect(a).toMatch(/^hh_[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(a);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).not.toContain(a);
  });
  it('parses only well-formed bearer hh_ tokens', () => {
    const t = generateToken();
    const r = (h?: string) => new Request('http://x/', { headers: h ? { authorization: h } : {} });
    expect(bearerToken(r(`Bearer ${t}`))).toBe(t);
    expect(bearerToken(r(`Bearer nope`))).toBeNull();
    expect(bearerToken(r(`Bearer ${t}x`))).toBeNull();
    expect(bearerToken(r())).toBeNull();
  });
});

describe('401 without credentials (no DB)', () => {
  const req = (m = 'GET') => new Request('http://x/api', { method: m });
  it('listings GET', async () => expect((await listingsGET(req())).status).toBe(401));
  it('token routes are session-only', async () => {
    expect((await tokensGET()).status).toBe(401);
    expect((await tokensPOST(req('POST'))).status).toBe(401);
    expect((await tokensDELETE(req('DELETE'))).status).toBe(401);
  });
});
