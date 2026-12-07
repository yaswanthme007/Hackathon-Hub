import { describe, it, expect } from 'vitest';
import { normalizeUrl, contentHash, parsePrizeUsd, diffListing } from '@/lib/listings/normalize';
import type { ListingInput } from '@/lib/listings/types';
import type { Listing } from '@/lib/db/schema';

const base: ListingInput = {
  source: 'devpost', externalId: '1', url: 'https://devpost.com/h/1', title: 'Hack', description: 'd',
  imageUrl: null, organizer: 'Org', prizeText: '$100', tags: ['ai'], mode: 'online', location: null,
  city: null, country: null, participants: 10,
  registrationDeadline: new Date('2026-12-10T00:00:00Z'), startsAt: new Date('2026-12-12T00:00:00Z'),
  endsAt: new Date('2026-12-14T00:00:00Z'), winnersAnnounced: false,
};
const stored = { ...base, id: 'x', prizeUsd: 100, winnersAnnounced: false, contentHash: 'h' } as unknown as Listing;

describe('normalizeUrl', () => {
  it('normalizes', () => {
    expect(normalizeUrl('HTTPS://Unstop.com/hackathons/abc/?ref=x#top')).toBe('https://unstop.com/hackathons/abc');
    expect(normalizeUrl('https://devpost.com/')).toBe('https://devpost.com');
  });
});

describe('parsePrizeUsd', () => {
  it('parses', () => {
    expect(parsePrizeUsd('$10,000 in prizes')).toBe(10000);
    expect(parsePrizeUsd('₹1,00,000')).toBe(1200);
    expect(parsePrizeUsd('Swag + goodies')).toBeNull();
    expect(parsePrizeUsd(null)).toBeNull();
  });
  it('word boundary and zero rounding', () => {
    expect(parsePrizeUsd('Top performers 500')).toBeNull();
    expect(parsePrizeUsd('Winners 1000')).toBeNull();
    expect(parsePrizeUsd('₹500')).toBeNull();
    expect(parsePrizeUsd('Rs. 1,00,000')).toBe(1200);
  });
});

describe('contentHash', () => {
  it('ignores participants, reacts to title', () => {
    expect(contentHash(base)).toBe(contentHash({ ...base, participants: 999 }));
    expect(contentHash(base)).not.toBe(contentHash({ ...base, title: 'Other' }));
  });
});

describe('diffListing', () => {
  it('deadline moved 2 days', () => {
    const nd = new Date('2026-12-12T00:00:00Z');
    const r = diffListing(stored, { ...base, registrationDeadline: nd });
    expect(r.changes).toEqual([{ field: 'registration_deadline', kind: 'deadline_moved', old: '2026-12-10T00:00:00.000Z', new: nd.toISOString() }]);
    expect(r.patch.registrationDeadline).toEqual(nd);
  });
  it('3 minute move ignored', () => {
    const r = diffListing(stored, { ...base, registrationDeadline: new Date('2026-12-10T00:03:00Z') });
    expect(r.changes).toEqual([]);
    expect('registrationDeadline' in r.patch).toBe(false);
  });
  it('null incoming never nulls', () => {
    const r = diffListing(stored, { ...base, registrationDeadline: null });
    expect(r.changes).toEqual([]);
    expect('registrationDeadline' in r.patch).toBe(false);
  });
  it('winners announced', () => {
    const r = diffListing(stored, { ...base, winnersAnnounced: true });
    expect(r.changes).toEqual([{ field: 'winners_announced', kind: 'results_posted', old: 'false', new: 'true' }]);
    expect(r.patch.winnersAnnounced).toBe(true);
  });
  it('zero participants / empty tags do not overwrite stored', () => {
    const s = { ...stored, participants: 50, tags: ['ai'] } as unknown as Listing;
    const r = diffListing(s, { ...base, participants: 0, tags: [] });
    expect('participants' in r.patch).toBe(false);
    expect('tags' in r.patch).toBe(false);
  });
  it('zero participants fills when stored is not positive', () => {
    const s = { ...stored, participants: null, tags: [] } as unknown as Listing;
    const r = diffListing(s, { ...base, participants: 0, tags: ['x'] });
    expect(r.patch.participants).toBe(0);
    expect(r.patch.tags).toEqual(['x']);
  });
  it('first fill of null deadline: patch, no change row', () => {
    const s = { ...stored, registrationDeadline: null } as unknown as Listing;
    const r = diffListing(s, base);
    expect(r.changes).toEqual([]);
    expect(r.patch.registrationDeadline).toEqual(base.registrationDeadline);
  });
  it('plain fields go to patch only', () => {
    const r = diffListing(stored, { ...base, title: 'New', description: 'nd', participants: 50 });
    expect(r.changes).toEqual([]);
    expect(r.patch).toMatchObject({ title: 'New', description: 'nd', participants: 50 });
  });
});
