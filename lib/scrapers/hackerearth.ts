import type { ListingInput } from '@/lib/listings/types';
import { politeGet } from './http';
import { dedupeByExternalId, isRecord, safeUrl, str, stripHtml, toDate } from './util';

const BASE = 'https://www.hackerearth.com';

export function normalizeHackerEarth(raw: unknown): ListingInput[] {
  if (!isRecord(raw) || !Array.isArray(raw.response)) return [];
  const out: ListingInput[] = [];
  for (const c of raw.response) {
    if (!isRecord(c)) continue;
    const title = str(c.title);
    const rawUrl = str(c.url);
    if (!title || !rawUrl) continue;
    const url = safeUrl(rawUrl.startsWith('http') ? rawUrl : `${BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`);
    if (!url) continue;
    // Full path (e.g. challenges/hackathon/<slug>): the last segment alone can collide across event types.
    const externalId = new URL(url).pathname.replace(/^\/+|\/+$/g, '') || url;

    out.push({
      source: 'hackerearth',
      externalId,
      url,
      title,
      description: stripHtml(c.description, 400),
      imageUrl: str(c.cover_image) ?? str(c.thumbnail),
      organizer: 'HackerEarth',
      prizeText: null,
      tags: [],
      mode: 'online',
      location: null,
      city: null,
      country: null,
      participants: 0,
      registrationDeadline: null,
      startsAt: toDate(str(c.start_tz)) ?? toDate(str(c.start_utc_tz)),
      endsAt: toDate(str(c.end_tz)) ?? toDate(str(c.end_utc_tz)),
      winnersAnnounced: null,
    });
  }
  return out;
}

export async function fetchHackerEarth(): Promise<ListingInput[]> {
  const data = await politeGet<unknown>(`${BASE}/chrome-extension/events/`);
  return dedupeByExternalId(normalizeHackerEarth(data));
}
