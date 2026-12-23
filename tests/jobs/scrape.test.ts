import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SOURCE_NAMES, type ListingInput } from '@/lib/listings/types';

const upsert = vi.hoisted(() => vi.fn());
const beatMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/jobs/upsert', () => ({ upsertListings: upsert }));
vi.mock('@/lib/jobs/heartbeat', () => ({ beat: beatMock, readHealth: vi.fn() }));

// chainable, awaitable stand-in for the drizzle client
const chain = (): unknown =>
  new Proxy(function () {}, {
    get: (_t, p) => (p === 'then' ? (res: (v: unknown) => void) => res([]) : chain()),
    apply: () => chain(),
  });
const fakeDb = chain() as never;

import { runScrape, defaultSources } from '@/lib/jobs/scrape';

const row = (id: string): ListingInput => ({
  source: 'devpost', externalId: id, url: 'https://x/' + id, title: id, description: null, imageUrl: null,
  organizer: null, prizeText: null, tags: [], mode: 'online', location: null, city: null, country: null,
  participants: 0, registrationDeadline: null, startsAt: null, endsAt: null, winnersAnnounced: null,
});

beforeEach(() => {
  upsert.mockReset().mockResolvedValue({ inserted: 0, updated: 0, changes: 0 });
  beatMock.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe('runScrape', () => {
  it('isolates a throwing source from the others', async () => {
    const rows = [row('a'), row('b'), row('c')];
    const r = await runScrape({
      db: fakeDb,
      sources: ['devpost', 'devfolio'],
      scrapers: {
        devpost: async () => { throw new Error('unstop: blocked (HTTP 403)'); },
        devfolio: async () => rows,
      },
    });
    expect(r.ok).toBe(false);
    expect(r.results.devpost.ok).toBe(false);
    expect(r.results.devpost.error).toContain('403');
    expect(r.results.devfolio).toEqual({ ok: true, count: 3 });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).toEqual(rows);
    expect(beatMock).toHaveBeenCalledWith('scrape', expect.objectContaining({ ok: false }), fakeDb);
  });

  it('one failing source out of three keeps the run healthy but is reported', async () => {
    const good = async () => [row('a')];
    const r = await runScrape({
      db: fakeDb, sources: ['devpost', 'devfolio', 'mlh'],
      scrapers: { devpost: async () => { throw new Error('boom'); }, devfolio: good, mlh: good },
    });
    expect(r.ok).toBe(true);
    expect(r.results.devpost).toEqual({ ok: false, count: 0, error: 'boom' });
  });

  it('times out a hanging source after 90s without blocking others', async () => {
    vi.useFakeTimers();
    const p = runScrape({
      db: fakeDb,
      sources: ['devpost', 'devfolio'],
      scrapers: { devpost: () => new Promise(() => {}), devfolio: async () => [row('a')] },
    });
    await vi.advanceTimersByTimeAsync(90_000);
    const r = await p;
    expect(r.results.devpost.ok).toBe(false);
    expect(r.results.devpost.error).toMatch(/timed out/);
    expect(r.results.devfolio.ok).toBe(true);
    expect(r.ok).toBe(false);
  });

  it('treats an empty result as a failure and skips upsert', async () => {
    const r = await runScrape({ db: fakeDb, sources: ['devpost'], scrapers: { devpost: async () => [] } });
    expect(r.ok).toBe(false);
    expect(r.results.devpost).toEqual({ ok: false, count: 0, error: 'devpost: 0 rows' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('fails with no sources when the list is explicitly empty', async () => {
    const r = await runScrape({ db: fakeDb, sources: [] });
    expect(r.ok).toBe(false);
    expect(r.results).toEqual({});
    expect(beatMock.mock.calls[0][0]).toBe('scrape');
    expect(beatMock.mock.calls[0][1]).toMatchObject({ ok: false, error: 'no sources' });
  });

  it('reports ok=false to beat when cleanup throws', async () => {
    const failing = {
      insert: () => chain(),
      select: () => chain(),
      delete: () => { throw new Error('cleanup kaboom'); },
    } as never;
    const r = await runScrape({ db: failing, sources: ['devpost'], scrapers: { devpost: async () => [row('a')] } });
    expect(r.ok).toBe(false);
    expect(beatMock).toHaveBeenCalledWith(
      'scrape',
      expect.objectContaining({ ok: false, error: expect.stringContaining('cleanup') }),
      failing,
    );
  });
});

describe('defaultSources', () => {
  it('uses every source by default', () => {
    expect(defaultSources({})).toEqual([...SOURCE_NAMES]);
  });
  it('falls back to defaults when SCRAPE_SOURCES has no valid names', () => {
    expect(defaultSources({ SCRAPE_SOURCES: 'bogus, ,nope' })).toEqual([...SOURCE_NAMES]);
  });
  it('reads SCRAPE_SOURCES, ignoring unknown entries', () => {
    expect(defaultSources({ SCRAPE_SOURCES: 'unstop, devpost,bogus' })).toEqual(['unstop', 'devpost']);
  });
});
