import type { ListingInput } from '@/lib/listings/types';
import { politeGet } from './http';
import { dedupeByExternalId, isRecord, safeUrl, str, toDate } from './util';

export function normalizeHackClub(raw: unknown): ListingInput[] {
  if (!Array.isArray(raw)) return [];
  const out: ListingInput[] = [];
  for (const e of raw.filter(isRecord)) {
    const id = str(e.id);
    const title = str(e.name);
    const url = safeUrl(str(e.website));
    if (!id || !title || !url) continue;
    const mode = e.virtual === true ? 'online' : e.hybrid === true ? 'hybrid' : 'offline';
    out.push({
      source: 'hackclub', externalId: id, url, title, description: null, imageUrl: str(e.banner) ?? str(e.logo),
      organizer: null, prizeText: null, tags: [], mode,
      location: mode === 'online' ? null : [str(e.city), str(e.country)].filter(Boolean).join(', ') || null,
      city: str(e.city), country: str(e.country), participants: 0, registrationDeadline: null,
      startsAt: toDate(e.start), endsAt: toDate(e.end), winnersAnnounced: null,
    });
  }
  return dedupeByExternalId(out);
}

export async function fetchHackClub(): Promise<ListingInput[]> {
  return normalizeHackClub(await politeGet<unknown>('https://hackathons.hackclub.com/api/events/upcoming'));
}
