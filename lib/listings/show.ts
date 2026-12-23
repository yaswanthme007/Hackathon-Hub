import type { ListingView } from './columns';

export const SOURCE_LABEL: Record<string, string> = {
  unstop: 'Unstop', devfolio: 'Devfolio', devpost: 'Devpost', hackerearth: 'HackerEarth', mlh: 'MLH', hackclub: 'Hack Club',
  meetup: 'Meetup', luma: 'Luma', watchlist: 'the organiser', manual: 'the page you added',
};

/** "Online", "Bengaluru", or "In person" when the site gives no city. */
export function placeOf(l: Pick<ListingView, 'mode' | 'city' | 'location'>): string {
  if (l.mode === 'online') return 'Online';
  const where = l.city || l.location?.split(',')[0]?.trim();
  if (!where) return l.mode ? 'In person' : 'Place not stated';
  return l.mode === 'hybrid' ? `${where} or online` : where;
}

export type When = { kind: 'closes' | 'opens' | 'starts'; at: Date } | { kind: 'expected'; at: Date } | { kind: 'open' };

/** The one date that matters now: when it opens if it has not, else when it closes. */
export function whenOf(l: Pick<ListingView, 'kind' | 'source' | 'registrationDeadline' | 'startsAt' | 'endsAt' | 'opensExpectedAt'>, now: Date): When {
  if (l.opensExpectedAt && l.opensExpectedAt > now && !l.registrationDeadline) return { kind: 'expected', at: l.opensExpectedAt };
  if (l.source === 'watchlist' && l.startsAt && l.startsAt > now) return { kind: 'opens', at: l.startsAt };
  if (l.registrationDeadline) return { kind: 'closes', at: l.registrationDeadline };
  if (l.kind === 'event' && l.startsAt) return { kind: 'starts', at: l.startsAt };
  if (l.endsAt) return { kind: 'closes', at: l.endsAt };
  return { kind: 'open' };
}
