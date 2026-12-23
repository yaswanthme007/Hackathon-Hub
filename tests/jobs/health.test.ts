import { describe, it, expect } from 'vitest';
import { readHealth } from '@/lib/jobs/heartbeat';

const NOW = new Date('2026-12-07T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000);
const dbWith = (rows: unknown[]) =>
  ({ select: () => ({ from: () => ({ where: () => Promise.resolve(rows) }) }) }) as never;
const scrapeOk = { name: 'scrape', lastOkAt: hoursAgo(1), lastError: null };

describe('readHealth', () => {
  it('ok when last success 25h ago', async () => {
    const h = await readHealth(NOW, dbWith([{ name: 'scrape', lastOkAt: hoursAgo(25), lastError: null }]));
    expect(h.ok).toBe(true);
    expect(h.checks.scrape.ok).toBe(true);
  });
  it('stale at 27h', async () => {
    const h = await readHealth(NOW, dbWith([{ name: 'scrape', lastOkAt: hoursAgo(27), lastError: null }]));
    expect(h.ok).toBe(false);
    expect(h.checks.scrape.reason).toBe('stale');
  });
  it('never_ran with no row', async () => {
    const h = await readHealth(NOW, dbWith([]));
    expect(h.ok).toBe(false);
    expect(h.checks.scrape.reason).toBe('never_ran');
    expect(h.checks.scrape.lastOkAt).toBeNull();
  });
  it('last_run_failed without leaking the error text', async () => {
    const h = await readHealth(NOW, dbWith([{ name: 'scrape', lastOkAt: hoursAgo(1), lastError: 'postgres://secret@host' }]));
    expect(h.ok).toBe(false);
    expect(h.checks.scrape.reason).toBe('last_run_failed');
    expect(JSON.stringify(h)).not.toContain('secret');
  });

  describe('tick', () => {
    it('omitted (not red) when tick never ran', async () => {
      const h = await readHealth(NOW, dbWith([scrapeOk]));
      expect(h.ok).toBe(true);
      expect(h.checks.tick).toBeUndefined();
    });
    it('ok at 1.5h', async () => {
      const h = await readHealth(NOW, dbWith([scrapeOk, { name: 'tick', lastOkAt: hoursAgo(1.5), lastError: null }]));
      expect(h.ok).toBe(true);
      expect(h.checks.tick.ok).toBe(true);
    });
    it('stale after 2h', async () => {
      const h = await readHealth(NOW, dbWith([scrapeOk, { name: 'tick', lastOkAt: hoursAgo(2.1), lastError: null }]));
      expect(h.ok).toBe(false);
      expect(h.checks.tick.reason).toBe('stale');
      expect(h.checks.scrape.ok).toBe(true);
    });
    it('last run failed', async () => {
      const h = await readHealth(NOW, dbWith([scrapeOk, { name: 'tick', lastOkAt: hoursAgo(0.5), lastError: 'boom' }]));
      expect(h.ok).toBe(false);
      expect(h.checks.tick.reason).toBe('last_run_failed');
    });
  });
});
