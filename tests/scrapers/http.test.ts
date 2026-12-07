import { describe, it, expect } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { politeGet, politePost, SCRAPER_UA, sleep } from '@/lib/scrapers/http';

function serve(handler: http.RequestListener): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const s = http.createServer(handler).listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => { s.closeAllConnections(); s.close(() => r()); }),
      });
    });
  });
}

describe('polite http', () => {
  it('sends the scraper User-Agent and query params on GET', async () => {
    let seen: { ua?: string; url?: string } = {};
    const srv = await serve((req, res) => {
      seen = { ua: req.headers['user-agent'], url: req.url };
      res.setHeader('content-type', 'application/json');
      res.end('{"ok":true}');
    });
    try {
      const out = await politeGet<{ ok: boolean }>(`${srv.url}/x`, { params: { page: 2 } });
      expect(out).toEqual({ ok: true });
      expect(seen.ua).toBe('HackathonHub/2.0 (personal)');
      expect(SCRAPER_UA).toBe('HackathonHub/2.0 (personal)');
      expect(seen.url).toBe('/x?page=2');
    } finally { await srv.close(); }
  });

  it('sends JSON body and UA on POST', async () => {
    let body = '';
    let ua: string | undefined;
    const srv = await serve((req, res) => {
      ua = req.headers['user-agent'];
      req.on('data', (c) => (body += c));
      req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end('{"n":1}'); });
    });
    try {
      const out = await politePost<{ n: number }>(srv.url, { a: 1 });
      expect(out).toEqual({ n: 1 });
      expect(JSON.parse(body)).toEqual({ a: 1 });
      expect(ua).toBe(SCRAPER_UA);
    } finally { await srv.close(); }
  });

  it('rejects after timeoutMs', async () => {
    const srv = await serve(() => { /* never respond */ });
    try {
      const t0 = Date.now();
      await expect(politeGet(srv.url, { timeoutMs: 100 })).rejects.toThrow();
      expect(Date.now() - t0).toBeLessThan(2000);
    } finally { await srv.close(); }
  });

  it('sleep resolves after delay', async () => {
    const t0 = Date.now();
    await sleep(30);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(25);
  });

  it('never lets caller headers override the User-Agent (any casing)', async () => {
    const seen: (string | undefined)[] = [];
    const srv = await serve((req, res) => {
      seen.push(req.headers['user-agent']);
      req.resume();
      req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end('{}'); });
    });
    try {
      await politeGet(srv.url, { headers: { 'user-agent': 'Mozilla/5.0 evil' } });
      await politeGet(srv.url, { headers: { 'User-Agent': 'Mozilla/5.0 evil', 'USER-AGENT': 'x' } });
      await politePost(srv.url, {}, { headers: { 'uSeR-aGeNt': 'Mozilla/5.0 evil' } });
      expect(seen).toEqual([SCRAPER_UA, SCRAPER_UA, SCRAPER_UA]);
    } finally { await srv.close(); }
  });
});
