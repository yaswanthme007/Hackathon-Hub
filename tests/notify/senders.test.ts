import { EventEmitter } from 'node:events';
import { createECDH, randomBytes } from 'node:crypto';
import https from 'node:https';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateVAPIDKeys } from 'web-push';
import { appUrl, realSenders } from '@/lib/notify/senders';

const n = { id: '1', type: 'reminder' as const, title: 'T', body: 'B <b>', url: '/h/1', dedupeKey: 'k' };
const keys = generateVAPIDKeys();
const env = { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'https://app.example.test' };
const device = () => {
  const e = createECDH('prime256v1');
  return { id: 's', endpoint: 'https://push.example.test/abc', p256dh: e.generateKeys().toString('base64url'), auth: randomBytes(16).toString('base64url') };
};
/** Stands in for the push service, below the real web-push library. */
function service(status: number) {
  return vi.spyOn(https, 'request').mockImplementation(((_o: unknown, cb: (r: EventEmitter) => void) => {
    const req = Object.assign(new EventEmitter(), { write: vi.fn(), setTimeout: vi.fn(), destroy: vi.fn(), end: () => {
      const res = Object.assign(new EventEmitter(), { statusCode: status, headers: {} });
      cb(res);
      res.emit('data', '');
      res.emit('end');
    } });
    return req;
  }) as never);
}
afterEach(() => vi.restoreAllMocks());

describe('realSenders', () => {
  it('signs, encrypts and posts a push through the real library', async () => {
    const spy = service(201);
    expect(await realSenders(env).push(device(), n)).toBe('ok');
    const o = spy.mock.calls[0][0] as unknown as { hostname: string; headers: Record<string, string> };
    expect(o.hostname).toBe('push.example.test');
    expect(o.headers.Authorization).toMatch(/^vapid t=.+, k=/);
    expect(o.headers['Content-Encoding']).toBe('aes128gcm');
  });
  it.each([[410, 'gone'], [404, 'gone'], [500, 'error']])('status %i means %s', async (status, result) => {
    service(status);
    expect(await realSenders(env).push(device(), n)).toBe(result);
  });
  it('skips channels without keys', async () => {
    expect(await realSenders({}).push(device(), n)).toBe('skipped');
    expect(await realSenders({}).email('a@b.test', n)).toBe('skipped');
  });
  it('emails with an idempotency key and escaped text', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"id":"x"}', { status: 200, headers: { 'content-type': 'application/json' } }));
    expect(await realSenders({ RESEND_API_KEY: 're_x', EMAIL_FROM: 'a@b.test', APP_URL: 'https://app.example.test/' }).email('me@b.test', n)).toBe('ok');
    const init = f.mock.calls[0][1]!;
    expect(new Headers(init.headers).get('idempotency-key')).toBe('k');
    expect(String(init.body)).toContain('https://app.example.test/h/1');
    expect(String(init.body)).toContain('B &lt;b&gt;');
  });
  it('knows its own address', () => expect(appUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'x.vercel.app' })).toBe('https://x.vercel.app'));
});
