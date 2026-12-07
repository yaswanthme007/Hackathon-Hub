import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/scrapers/http', () => ({
  politeGet: vi.fn(),
  politePost: vi.fn(),
  sleep: vi.fn(async () => {}),
  SCRAPER_UA: 'x',
}));

import { politeGet, politePost, sleep } from '@/lib/scrapers/http';
import { fetchDevpost } from '@/lib/scrapers/devpost';
import { fetchDevfolio } from '@/lib/scrapers/devfolio';
import { fetchHackerEarth } from '@/lib/scrapers/hackerearth';
import { PAGE_DELAY_MS } from '@/lib/scrapers/util';

const dp = (id: number, title = `T${id}`) => ({ id, title, url: `https://h${id}.devpost.com/` });
const df = (slug: string) => ({ _source: { slug, name: slug } });

describe('in-run dedupe and pacing', () => {
  beforeEach(() => vi.clearAllMocks());

  it('PAGE_DELAY_MS is at least 700', () => {
    expect(PAGE_DELAY_MS).toBeGreaterThanOrEqual(700);
  });

  it('devpost: duplicate across pages kept once (first wins); sleeps >= 700ms between pages', async () => {
    vi.mocked(politeGet)
      .mockResolvedValueOnce({ hackathons: [dp(1, 'first'), dp(2)] })
      .mockResolvedValueOnce({ hackathons: [dp(2, 'dupe'), dp(3)] })
      .mockResolvedValueOnce({ hackathons: [] });
    const out = await fetchDevpost();
    expect(out.map((i) => i.externalId)).toEqual(['1', '2', '3']);
    expect(out[1].title).toBe('T2');
    for (const c of vi.mocked(sleep).mock.calls) expect(c[0]).toBeGreaterThanOrEqual(700);
    expect(vi.mocked(sleep)).toHaveBeenCalled();
  });

  it('devfolio: duplicate across pages kept once', async () => {
    const page1 = { hits: { hits: Array.from({ length: 50 }, (_, i) => df(`s${i}`)) } };
    const page2 = { hits: { hits: [df('s0'), df('extra')] } };
    vi.mocked(politePost).mockResolvedValueOnce(page1).mockResolvedValueOnce(page2);
    const out = await fetchDevfolio();
    expect(out).toHaveLength(51);
    expect(new Set(out.map((i) => i.externalId)).size).toBe(51);
    for (const c of vi.mocked(sleep).mock.calls) expect(c[0]).toBeGreaterThanOrEqual(700);
  });

  it('hackerearth: duplicate url in one response kept once', async () => {
    const e = { title: 'A', url: 'https://www.hackerearth.com/challenges/hackathon/foo/' };
    vi.mocked(politeGet).mockResolvedValueOnce({ response: [e, e] });
    expect(await fetchHackerEarth()).toHaveLength(1);
  });
});
