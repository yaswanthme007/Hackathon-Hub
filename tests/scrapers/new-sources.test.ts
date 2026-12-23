import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import live from '@/lib/scrapers/__fixtures__/unstop-live.json';
import hackclub from '@/lib/scrapers/__fixtures__/hackclub.json';
import { normalizeUnstop } from '@/lib/scrapers/unstop';
import { normalizeHackClub } from '@/lib/scrapers/hackclub';
import { mlhSeason, normalizeMlh } from '@/lib/scrapers/mlh';
import { normalizeEvents } from '@/lib/scrapers/events';
import { fetchWatchlist } from '@/lib/watchlist/data';
import { scoreListing } from '@/lib/value/score';
import type { ListingInput } from '@/lib/listings/types';
import { expectValidListings, GARBAGE } from './helpers';

const html = (f: string) => readFileSync(`lib/scrapers/__fixtures__/${f}.html`, 'utf8');
const score = (l: ListingInput) =>
  scoreListing({ ...l, kind: l.kind ?? 'hackathon', detail: l.detail ?? null, prizeInr: l.prizeInr ?? null, career: l.career ?? false }, null);

describe('Unstop, live shape', () => {
  const items = normalizeUnstop(live);
  it('reads prizes, place and deadline', () => {
    expectValidListings(items, 'unstop');
    const vit = items.find((i) => i.title.startsWith("Defy'27"))!;
    expect(vit).toMatchObject({ prizeInr: 2_000_000, prizeText: '₹20 lakh', mode: 'hybrid', city: 'Chennai', country: 'India' });
    expect(vit.registrationDeadline).toBeInstanceOf(Date);
    expect(score(vit).tier).toBe('top');
  });
  it('flags the 10 crore claim and hides the drone contest', () => {
    expect(score(items.find((i) => i.title.startsWith('Hack Uttar'))!)).toMatchObject({ tier: 'good', flags: ['prize_unverified'] });
    expect(score(items.find((i) => i.title.startsWith('Drone'))!).reasons.some((r) => r.kind === 'abroad')).toBe(false);
  });
  it('reads a job or internship prize', () => expect(items.some((i) => i.career)).toBe(true));
});

describe('MLH, Hack Club, Luma, Meetup', () => {
  it('MLH reads upcoming events only', () => {
    const items = normalizeMlh(html('mlh'));
    expectValidListings(items, 'mlh');
    expect(items).toHaveLength(3);
  });
  it('MLH season rolls over in July', () => {
    expect([mlhSeason(new Date('2026-06-30T00:00:00Z')), mlhSeason(new Date('2026-12-23T00:00:00Z'))]).toEqual([2026, 2027]);
  });
  it('Hack Club', () => expectValidListings(normalizeHackClub(hackclub), 'hackclub'));
  it.each(['luma', 'meetup'] as const)('%s events start as their deadline', (s) => {
    const items = normalizeEvents(html(s), s);
    expectValidListings(items, s);
    expect(items.every((i) => i.kind === 'event' && i.registrationDeadline?.getTime() === i.startsAt?.getTime())).toBe(true);
  });
  it('are safe on garbage', () => {
    for (const g of GARBAGE) {
      expect(normalizeMlh(g)).toEqual([]);
      expect(normalizeHackClub(g)).toEqual([]);
      expect(normalizeEvents(g, 'luma')).toEqual([]);
    }
    expect(normalizeEvents('<script type="application/ld+json">{bad</script>', 'luma')).toEqual([]);
  });
});

describe('watchlist', () => {
  it('every programme is shown, and a closed one drops off', async () => {
    const items = await fetchWatchlist(new Date('2026-12-23T00:00:00Z'));
    expect(items.every((i) => score(i).tier !== 'hidden')).toBe(true);
    expect((await fetchWatchlist(new Date('2027-04-01T00:00:00Z'))).map((i) => i.externalId)).not.toContain('gsoc-2027');
  });
});
