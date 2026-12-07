import { describe, it, expect } from 'vitest';
import fixture from '@/lib/scrapers/__fixtures__/unstop.json';
import { normalizeUnstop } from '@/lib/scrapers/unstop';
import { expectValidListings, GARBAGE } from './helpers';

describe('normalizeUnstop', () => {
  const items = normalizeUnstop(fixture);

  it('returns valid listings', () => {
    expectValidListings(items, 'unstop');
    expect(items).toHaveLength(3);
  });
  it('externalId is the competition id as string', () => {
    expect(items[0].externalId).toBe('1012345');
  });
  it('uses regnRequirements.end_regn_dt, else application_deadline', () => {
    expect(items[0].registrationDeadline?.toISOString()).toBe(new Date('2026-12-20T23:59:00+05:30').toISOString());
    expect(items[1].registrationDeadline?.toISOString()).toBe(new Date('2027-01-05T23:59:00+05:30').toISOString());
  });
  it('tags include required_skills names (and tags)', () => {
    expect(items[0].tags).toEqual(expect.arrayContaining(['Python', 'Machine Learning', 'AI']));
  });
  it('maps mode and location', () => {
    expect(items.map((i) => i.mode)).toEqual(['online', 'offline', 'hybrid']);
    expect(items[0].location).toBeNull();
    expect(items[1].location).toBe('Bengaluru, India');
    expect(items[1].city).toBe('Bengaluru');
  });
  it('builds https urls and strips description html', () => {
    expect(items[0].url).toBe('https://unstop.com/hackathons/codesprint-online-hackathon-2026-1012345');
    expect(items[1].url).toBe('https://unstop.com/hackathons/smart-city-offline-hackathon-1012399');
    expect(items[2].url).toBe('https://unstop.com/hackathons/fintech-hybrid-challenge-1012456');
    expect(items[0].description).toBe('A 48-hour online hackathon for builders.');
  });
  it('is safe on garbage', () => {
    for (const g of GARBAGE) expect(normalizeUnstop(g)).toEqual([]);
  });
});
