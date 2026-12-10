import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/auth/require', () => ({ requireUserId: async () => null }));
vi.mock('@/lib/milestones/queries', () => ({}));

const ctxL = { params: Promise.resolve({ id: 'x' }) };
const ctxM = { params: Promise.resolve({ mid: 'x' }) };

describe('milestone routes unauthenticated', () => {
  it('return 401', async () => {
    const l = await import('@/app/api/me/listings/[id]/milestones/route');
    const m = await import('@/app/api/me/milestones/[mid]/route');
    const req = () => new Request('http://x/', { method: 'POST', body: '{}' });
    expect((await l.GET(req(), ctxL)).status).toBe(401);
    expect((await l.POST(req(), ctxL)).status).toBe(401);
    expect((await m.PATCH(req(), ctxM)).status).toBe(401);
    expect((await m.DELETE(req(), ctxM)).status).toBe(401);
  });
});
