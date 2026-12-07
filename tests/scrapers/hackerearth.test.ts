import { describe, it, expect } from 'vitest';
import fixture from '@/lib/scrapers/__fixtures__/hackerearth.json';
import { normalizeHackerEarth } from '@/lib/scrapers/hackerearth';
import { expectValidListings, GARBAGE } from './helpers';

describe('normalizeHackerEarth', () => {
  const items = normalizeHackerEarth(fixture);
  it('returns valid listings', () => {
    expectValidListings(items, 'hackerearth');
    expect(items.length).toBe(2);
  });
  it('url absolute; externalId stable and non-empty', () => {
    expect(items[0].url).toBe('https://www.hackerearth.com/challenges/hackathon/contextcon-remember-everything');
    expect(items[0].externalId).toBe('challenges/hackathon/contextcon-remember-everything');
  });
  it('dates from start_tz/end_tz', () => {
    expect(items[0].startsAt?.toISOString()).toBe('2026-11-07T13:30:00.000Z');
    expect(items[0].endsAt?.toISOString()).toBe('2027-01-17T17:30:00.000Z');
  });
  it('description stripped of html and <=400 chars', () => {
    for (const i of items) {
      if (i.description) {
        expect(i.description.length).toBeLessThanOrEqual(400);
        expect(i.description).not.toMatch(/<[^>]+>/);
      }
    }
  });
  it('relative urls get absolutized', () => {
    const out = normalizeHackerEarth({ response: [{ title: 'T', url: '/challenges/hackathon/foo/', description: '<b>x</b>' }] });
    expect(out[0].url).toBe('https://www.hackerearth.com/challenges/hackathon/foo');
    expect(out[0].description).toBe('x');
  });
  it('externalId does not collide across event types with the same slug', () => {
    const out = normalizeHackerEarth({ response: [
      { title: 'A', url: 'https://www.hackerearth.com/challenges/hackathon/foo/' },
      { title: 'B', url: 'https://www.hackerearth.com/challenges/competitive/foo/' },
    ] });
    expect(new Set(out.map((i) => i.externalId)).size).toBe(2);
  });
  it('is safe on garbage', () => {
    for (const g of GARBAGE) expect(normalizeHackerEarth(g)).toEqual([]);
  });
});
