import { listings, type Listing } from '@/lib/db/schema';

/** What screens may see. Leaves out the search vector, page text, hashes and creator. */
export const listingCols = {
  id: listings.id, kind: listings.kind, source: listings.source, url: listings.url, title: listings.title,
  description: listings.description, imageUrl: listings.imageUrl, organizer: listings.organizer,
  prizeText: listings.prizeText, prizeUsd: listings.prizeUsd, prizeInr: listings.prizeInr, career: listings.career,
  tags: listings.tags, domains: listings.domains, mode: listings.mode, location: listings.location, city: listings.city,
  country: listings.country, timezone: listings.timezone, participants: listings.participants,
  registrationDeadline: listings.registrationDeadline, startsAt: listings.startsAt, endsAt: listings.endsAt,
  opensExpectedAt: listings.opensExpectedAt, winnersAnnounced: listings.winnersAnnounced,
  valueScore: listings.valueScore, valueTier: listings.valueTier, valueReasons: listings.valueReasons,
  valueFlags: listings.valueFlags, ai: listings.ai,
  firstSeenAt: listings.firstSeenAt, lastSeenAt: listings.lastSeenAt, updatedAt: listings.updatedAt,
};
export type ListingView = Pick<Listing, keyof typeof listingCols>;
