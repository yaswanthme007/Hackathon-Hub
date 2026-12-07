import { describe, it, expect, vi, afterEach } from 'vitest';
import { isPrivateAddress, safeFetchText, SafeFetchError } from '@/lib/net/safeFetch';

const pub = async () => ['8.8.8.8'];

afterEach(() => vi.restoreAllMocks());

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254',
    '0.0.0.0', '0.1.2.3', '100.64.0.1', '100.127.255.255', '::1', '::', 'fc00::1', 'fd12::1',
    'fe80::1', 'febf::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '0:0:0:0:0:ffff:a00:1',
  ])('private: %s', (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '::ffff:8.8.8.8', '1.1.1.1'])(
    'public: %s',
    (ip) => expect(isPrivateAddress(ip)).toBe(false),
  );

  it('treats non-IP strings as private (fail closed)', () => {
    expect(isPrivateAddress('not-an-ip')).toBe(true);
  });
});

describe('safeFetchText', () => {
  const code = async (p: Promise<unknown>) => {
    try { await p; } catch (e) { return e instanceof SafeFetchError ? e.code : 'other'; }
    return 'none';
  };

  it('rejects non-http schemes', async () => {
    expect(await code(safeFetchText('file:///etc/passwd', { lookup: pub }))).toBe('bad_scheme');
    expect(await code(safeFetchText('ftp://example.com/', { lookup: pub }))).toBe('bad_scheme');
  });

  it('rejects host resolving to a private address (any of several)', async () => {
    const f = vi.fn();
    expect(await code(safeFetchText('http://evil.test/', { lookup: async () => ['8.8.8.8', '127.0.0.1'], fetch: f }))).toBe('private_address');
    expect(f).not.toHaveBeenCalled();
  });

  it('rejects private IP literals without lookup', async () => {
    const lookup = vi.fn(pub);
    expect(await code(safeFetchText('http://127.0.0.1/', { lookup }))).toBe('private_address');
    expect(await code(safeFetchText('http://[::1]/', { lookup }))).toBe('private_address');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('returns text for a public host', async () => {
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => new Response("hello", { status: 200 }));
    const r = await safeFetchText('https://example.com/a', { lookup: pub, fetch: f });
    expect(r).toMatchObject({ finalUrl: 'https://example.com/a', status: 200, text: 'hello', truncated: false });
    expect(f.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });

  it('follows redirects and re-validates each hop', async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/x' } }));
    expect(await code(safeFetchText('https://example.com/', { lookup: pub, fetch: f }))).toBe('private_address');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('follows a relative redirect to the final url', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: '/b' } }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));
    const r = await safeFetchText('https://example.com/a', { lookup: pub, fetch: f });
    expect(r.finalUrl).toBe('https://example.com/b');
    expect(r.text).toBe('ok');
  });

  it('rejects a redirect to a bad scheme', async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'file:///etc/passwd' } }));
    expect(await code(safeFetchText('https://example.com/', { lookup: pub, fetch: f }))).toBe('bad_scheme');
  });

  it('throws too_many_redirects', async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/loop' } }));
    expect(await code(safeFetchText('https://example.com/', { lookup: pub, fetch: f }))).toBe('too_many_redirects');
    expect(f).toHaveBeenCalledTimes(4);
  });

  it('truncates body above maxBytes and stops reading', async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) { pulled++; c.enqueue(new Uint8Array(1000).fill(97)); },
    });
    const f = vi.fn(async () => new Response(stream, { status: 200 }));
    const r = await safeFetchText('https://example.com/', { lookup: pub, fetch: f, maxBytes: 2500 });
    expect(r.truncated).toBe(true);
    expect(r.text.length).toBe(2500);
    expect(pulled).toBeLessThan(10);
  });

  it('defaults maxBytes to 1 MB', async () => {
    const big = 'a'.repeat(1_048_576 + 10);
    const f = vi.fn(async () => new Response(big, { status: 200 }));
    const r = await safeFetchText('https://example.com/', { lookup: pub, fetch: f });
    expect(r.truncated).toBe(true);
    expect(r.text.length).toBe(1_048_576);
  });

  it('times out', async () => {
    const f = vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(init.signal!.reason));
    }));
    expect(await code(safeFetchText('https://example.com/', { lookup: pub, fetch: f, timeoutMs: 20 }))).toBe('timeout');
  });
});
