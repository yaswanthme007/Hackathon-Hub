import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const auth = vi.fn();
vi.mock('@/lib/auth/index', () => ({ auth: () => auth() }));
const verifyToken = vi.fn();
vi.mock('@/lib/auth/tokens', async (orig) => ({ ...(await orig<typeof import('@/lib/auth/tokens')>()), verifyToken: (t: string) => verifyToken(t) }));
const owner = vi.fn();
vi.mock('@/lib/db', () => ({ db: { select: () => ({ from: () => ({ where: () => ({ limit: () => owner() }) }) }) } }));

import { config, proxy } from '@/proxy';
import { isOpenPath, safeNext } from '@/lib/auth/gate';

const ask = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`http://app.test${path}`, { headers }));
const passed = (r: Response) => r.headers.get('x-middleware-next') === '1';
const TOKEN = { authorization: `Bearer hh_${'a'.repeat(43)}` };

describe('only registered emails get in', () => {
  beforeEach(() => {
    vi.stubEnv('ALLOWED_EMAILS', 'me@example.com');
    auth.mockResolvedValue(null);
    verifyToken.mockResolvedValue(null);
    owner.mockResolvedValue([]);
  });
  it.each(['/', '/today', '/winners/abc', '/h/1?x=2', '/settings'])('signed out: %s goes to sign-in and comes back after', async (p) => {
    const r = await ask(p);
    expect(r.status).toBe(307);
    const to = new URL(r.headers.get('location')!);
    expect(to.pathname).toBe('/signin');
    expect(to.searchParams.get('next')).toBe(p === '/' ? null : p);
  });
  it.each(['/api/listings', '/api/projects', '/api/listings/x/projects', '/api/me/listings', '/api/hackathons', '/api/cron', '/api/healthz'])('signed out: %s is 401', async (p) => {
    expect((await ask(p)).status).toBe(401);
  });
  it('a registered email passes; one taken off the list does not, even with a live session', async () => {
    auth.mockResolvedValue({ user: { id: 'u', email: 'Me@Example.com' } });
    expect(passed(await ask('/today'))).toBe(true);
    vi.stubEnv('ALLOWED_EMAILS', 'other@example.com');
    expect((await ask('/today')).status).toBe(307);
    vi.stubEnv('ALLOWED_EMAILS', '');
    expect((await ask('/api/listings')).status).toBe(401);
  });
  it('a token works only while its owner is registered', async () => {
    expect((await ask('/api/me/builds', TOKEN)).status).toBe(401);
    verifyToken.mockResolvedValue('u');
    owner.mockResolvedValue([{ email: 'gone@example.com' }]);
    expect((await ask('/api/me/builds', TOKEN)).status).toBe(401);
    owner.mockResolvedValue([{ email: 'me@example.com' }]);
    expect(passed(await ask('/api/me/builds', TOKEN))).toBe(true);
  });
  it('sign-in, health and the scheduled jobs stay reachable', () => {
    for (const p of ['/signin', '/api/auth/callback/google', '/api/health', '/api/cron/tick']) expect(isOpenPath(p), p).toBe(true);
    for (const p of ['/signin/x', '/api/authx', '/api/cron/tick/x', '/']) expect(isOpenPath(p), p).toBe(false);
  });
  it('the matcher skips only build files and app icons', () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    for (const p of ['/_next/static/a.js', '/sw.js', '/manifest.webmanifest', '/icon-192.png', '/icon.svg']) expect(re.test(p), p).toBe(false);
    for (const p of ['/', '/today', '/api/listings', '/sw.jsx', '/winners/icon.svg', '/icon.svg/x', '/h/sw.js']) expect(re.test(p), p).toBe(true);
  });
});

it('after sign-in only our own pages are opened', () => {
  expect(safeNext('/h/1?x=2')).toBe('/h/1?x=2');
  for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', '/%2F/..//evil.test'.replace('%2F', '/'), '/api/auth/signout', '/signin?next=/signin', undefined, ['/a']]) expect(safeNext(bad), String(bad)).toBe('/');
});
