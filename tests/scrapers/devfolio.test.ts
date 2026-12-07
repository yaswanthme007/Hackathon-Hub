import { describe, it, expect } from 'vitest';
import fixture from '@/lib/scrapers/__fixtures__/devfolio.json';
import { normalizeDevfolio } from '@/lib/scrapers/devfolio';
import { expectValidListings, GARBAGE } from './helpers';

describe('normalizeDevfolio', () => {
  const items = normalizeDevfolio(fixture);
  it('returns valid listings', () => {
    expectValidListings(items, 'devfolio');
    expect(items).toHaveLength(5);
  });
  it('externalId = slug; url = https://<slug>.devfolio.co', () => {
    expect(items[0].externalId).toBe('promptwaves');
    expect(items[0].url).toBe('https://promptwaves.devfolio.co');
  });
  it('registrationDeadline = reg_ends_at, winnersAnnounced = winner_announced', () => {
    expect(items[0].registrationDeadline?.toISOString()).toBe('2026-12-08T18:29:00.000Z');
    expect(items[0].winnersAnnounced).toBe(false);
    expect(items[0].startsAt?.toISOString()).toBe('2026-12-09T12:30:00.000Z');
  });
  it('maps mode/location/participants', () => {
    expect(items[0].mode).toBe('online');
    expect(items[2].mode).toBe('offline');
    expect(items[2].city).toBe('Myladi');
    expect(items[0].participants).toBe(760);
  });
  it('tags from themes[].name', () => {
    const out = normalizeDevfolio({ hits: { hits: [{ _source: { slug: 's', name: 'N', themes: [{ name: 'AI' }, { name: 'Web3' }], hackathon_setting: { winner_announced: true } } }] } });
    expect(out[0].tags).toEqual(['AI', 'Web3']);
    expect(out[0].winnersAnnounced).toBe(true);
  });
  it('is safe on garbage', () => {
    for (const g of GARBAGE) expect(normalizeDevfolio(g)).toEqual([]);
  });
});
