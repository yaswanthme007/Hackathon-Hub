import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const requireUserId = vi.fn();
vi.mock('@/lib/auth/require', () => ({ requireUserId: () => requireUserId() }));

import { POST } from '@/app/api/match/route';
import { GET as GETProjects } from '@/app/api/projects/route';
import { GET as GETDetail } from '@/app/api/listings/[id]/route';
import { GET as GETWinners } from '@/app/api/listings/[id]/winners/route';

const post = (body: unknown) =>
  POST(new Request('http://localhost/api/match', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));

describe('vault routes (no DB)', () => {
  beforeEach(() => requireUserId.mockResolvedValue('u1'));

  it('match: 401 when signed out', async () => {
    requireUserId.mockResolvedValue(null);
    expect((await post({ text: 'hello' })).status).toBe(401);
  });
  it.each([
    ['empty text', { text: '' }],
    ['oversize text', { text: 'x'.repeat(2001) }],
    ['too many tags', { text: 'ok', tags: Array.from({ length: 11 }, (_, i) => 't' + i) }],
    ['non-array tags', { text: 'ok', tags: 'ai' }],
    ['bad json', '{nope'],
  ])('match: 400 for %s', async (_n, body) => {
    expect((await post(body)).status).toBe(400);
  });
  it('projects: 400 when limit > 50 or bad year', async () => {
    expect((await GETProjects(new NextRequest('http://localhost/api/projects?limit=51'))).status).toBe(400);
    expect((await GETProjects(new NextRequest('http://localhost/api/projects?year=abc'))).status).toBe(400);
  });
  it('listing detail/winners: non-uuid id -> 404', async () => {
    const ctx = { params: Promise.resolve({ id: 'nope' }) };
    expect((await GETDetail(new Request('http://localhost/x'), ctx)).status).toBe(404);
    expect((await GETWinners(new Request('http://localhost/x'), ctx)).status).toBe(404);
  });
});
