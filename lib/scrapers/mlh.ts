import type { ListingInput } from '@/lib/listings/types';
import { politeGet } from './http';
import { dedupeByExternalId, isRecord, safeUrl, str, stringList, toDate } from './util';

/** MLH seasons are named after the year they end in and roll over in July. */
export function mlhSeason(now = new Date()): number {
  return now.getUTCMonth() >= 6 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

/** The season page ships its data as an Inertia JSON script tag. */
export function normalizeMlh(html: unknown): ListingInput[] {
  if (typeof html !== 'string') return [];
  const m = html.match(/<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return [];
  let page: unknown;
  try {
    page = JSON.parse(m[1]);
  } catch {
    return [];
  }
  const props = isRecord(page) && isRecord(page.props) ? page.props : {};
  const events = Array.isArray(props.upcomingEvents) ? props.upcomingEvents.filter(isRecord) : [];
  const out: ListingInput[] = [];
  for (const e of events) {
    const id = str(e.id);
    const title = str(e.name);
    const url = safeUrl(str(e.websiteUrl)) ?? safeUrl(`https://www.mlh.com${str(e.url) ?? ''}`);
    if (!id || !title || !url) continue;
    const venue = isRecord(e.venueAddress) ? e.venueAddress : {};
    const mode = e.formatType === 'digital' ? 'online' : e.formatType === 'hybrid' ? 'hybrid' : 'offline';
    const custom = isRecord(e.customFields) ? e.customFields : {};
    out.push({
      source: 'mlh', externalId: id, url, title, description: null,
      imageUrl: str(e.backgroundUrl) ?? str(e.logoUrl), organizer: str(e.organizationName) ?? 'Major League Hacking',
      prizeText: null, tags: stringList(custom.hackathon_focus), mode,
      location: mode === 'online' ? null : str(e.location), city: str(venue.city), country: str(venue.country),
      participants: 0, registrationDeadline: null, startsAt: toDate(e.startsAt), endsAt: toDate(e.endsAt), winnersAnnounced: null,
    });
  }
  return dedupeByExternalId(out);
}

export async function fetchMlh(): Promise<ListingInput[]> {
  return normalizeMlh(await politeGet<unknown>(`https://www.mlh.com/seasons/${mlhSeason()}/events`, { headers: { Accept: 'text/html' } }));
}
