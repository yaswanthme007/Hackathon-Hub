import { describe, it, expect } from 'vitest';
import fixture from '@/lib/scrapers/__fixtures__/devpost.json';
import { normalizeDevpost, parseDevpostDates } from '@/lib/scrapers/devpost';
import { expectValidListings, GARBAGE } from './helpers';

describe('parseDevpostDates', () => {
  it('parses "Nov 14 - Dec 15, 2025"', () => {
    const r = parseDevpostDates('Nov 14 - Dec 15, 2025');
    expect(r.start?.getFullYear()).toBe(2025);
    expect(r.start?.getMonth()).toBe(10);
    expect(r.end?.getMonth()).toBe(11);
    expect(r.end?.getDate()).toBe(15);
  });
  it('handles year-crossing "Dec 28 - Jan 05, 2027"', () => {
    const r = parseDevpostDates('Dec 28 - Jan 05, 2027');
    expect(r.start?.getFullYear()).toBe(2026);
    expect(r.end?.getFullYear()).toBe(2027);
  });
  it('handles full dates both sides', () => {
    const r = parseDevpostDates('Dec 02, 2025 - Feb 10, 2026');
    expect(r.start?.getFullYear()).toBe(2025);
    expect(r.end?.getFullYear()).toBe(2026);
  });
  it('returns nulls for junk', () => {
    expect(parseDevpostDates('soon')).toEqual({ start: null, end: null });
    expect(parseDevpostDates(null)).toEqual({ start: null, end: null });
  });
});

describe('normalizeDevpost', () => {
  const items = normalizeDevpost(fixture);
  it('returns valid listings', () => {
    expectValidListings(items, 'devpost');
    expect(items).toHaveLength(5);
  });
  it('maps ids, tags, organizer, winners', () => {
    expect(items[0].externalId).toBe('32309');
    expect(items[0].tags).toEqual(['Blockchain', 'Cybersecurity', 'Machine Learning/AI']);
    expect(items[0].organizer).toBe('SECE');
    expect(items[0].winnersAnnounced).toBe(false);
  });
  it('strips html from prize text and absolutizes image', () => {
    expect(items[0].prizeText).toBe('₹ 35,000');
    expect(items[0].imageUrl?.startsWith('https://')).toBe(true);
  });
  it('maps online from displayed_location; registrationDeadline = end', () => {
    expect(items[0].mode).toBe('online');
    expect(items[0].registrationDeadline?.getTime()).toBe(items[0].endsAt?.getTime());
  });
  it('winners_announced true and in-person location', () => {
    const out = normalizeDevpost({ hackathons: [{ id: 1, title: 'X', url: 'https://x.devpost.com/', winners_announced: true, displayed_location: { icon: 'map-marker', location: 'Austin, TX' }, description: '<p>hi &amp; bye</p>' }] });
    expect(out[0].winnersAnnounced).toBe(true);
    expect(out[0].mode).toBe('offline');
    expect(out[0].location).toBe('Austin, TX');
  });
  it('is safe on garbage', () => {
    for (const g of GARBAGE) expect(normalizeDevpost(g)).toEqual([]);
  });
});
