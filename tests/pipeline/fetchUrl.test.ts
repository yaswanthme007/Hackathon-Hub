import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const safeFetchText = vi.fn();
const requireUserId = vi.fn();
vi.mock('@/lib/net/safeFetch', async (orig) => ({ ...(await orig<typeof import('@/lib/net/safeFetch')>()), safeFetchText: (...a: unknown[]) => safeFetchText(...a) }));
vi.mock('@/lib/auth/require', () => ({ requireUserId: () => requireUserId() }));

import { GET } from '@/app/api/hackathons/fetch-url/route';
import { SafeFetchError } from '@/lib/net/safeFetch';

const call = (u: string) => GET(new NextRequest(`http://localhost/api/hackathons/fetch-url?url=${encodeURIComponent(u)}`));

describe('fetch-url route', () => {
  beforeEach(() => { safeFetchText.mockReset(); requireUserId.mockResolvedValue('u1'); });

  it('401 when unauthenticated', async () => {
    requireUserId.mockResolvedValue(null);
    expect((await call('https://devpost.com/x')).status).toBe(401);
  });
  it('maps SafeFetchError to 422 with platform', async () => {
    safeFetchText.mockRejectedValue(new SafeFetchError('private_address', 'Target resolves to a private address'));
    const res = await call('https://devpost.com/x');
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'Target resolves to a private address', platform: 'devpost' });
  });
  it('maps DNS errors to 422', async () => {
    safeFetchText.mockRejectedValue(Object.assign(new Error('getaddrinfo ENOTFOUND nope.invalid'), { code: 'ENOTFOUND' }));
    const res = await call('https://nope.invalid/');
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'Could not fetch page', platform: 'other' });
  });
  it('parses html on success', async () => {
    safeFetchText.mockResolvedValue({ finalUrl: 'x', status: 200, truncated: false, text: '<html><head><meta property="og:title" content="Cool Hack - Devpost"></head></html>' });
    const res = await call('https://devpost.com/x');
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe('Cool Hack');
  });
});
