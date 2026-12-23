import type { ListingInput, Source } from '@/lib/listings/types';
import { politeGet, sleep } from './http';
import { PAGE_DELAY_MS, dedupeByExternalId, isRecord, safeUrl, str, stripHtml, toDate } from './util';

/** Every schema.org Event embedded in a page as JSON-LD. */
export function jsonLdEvents(html: unknown): Record<string, unknown>[] {
  if (typeof html !== 'string') return [];
  const found: Record<string, unknown>[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 8) return;
    if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1));
    else if (isRecord(v)) {
      if (typeof v['@type'] === 'string' && v['@type'].endsWith('Event') && v.startDate && v.name) found.push(v);
      else Object.values(v).forEach((x) => walk(x, depth + 1));
    }
  };
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      walk(JSON.parse(m[1]), 0);
    } catch {
      // a broken block never hides the others
    }
  }
  return found;
}

export function normalizeEvents(html: unknown, source: Extract<Source, 'meetup' | 'luma'>): ListingInput[] {
  const out: ListingInput[] = [];
  for (const e of jsonLdEvents(html)) {
    const title = str(e.name);
    const url = safeUrl(str(e.url));
    if (!title || !url || String(e.eventStatus ?? '').includes('Cancelled')) continue;
    const org = Array.isArray(e.organizer) ? e.organizer.find(isRecord) : e.organizer;
    const place = Array.isArray(e.location) ? e.location.find(isRecord) : e.location;
    const addr = isRecord(place) && isRecord(place.address) ? place.address : {};
    const how = String(e.eventAttendanceMode ?? '');
    const mode = how.includes('Mixed') ? 'hybrid' : how.includes('Online') || (isRecord(place) && place['@type'] === 'VirtualLocation') ? 'online' : 'offline';
    const city = str(addr.addressLocality);
    const country = str(addr.addressCountry);
    const detail = stripHtml(e.description, 4000);
    const starts = toDate(e.startDate);
    out.push({
      source, kind: 'event', externalId: new URL(url).pathname.replace(/^\/+|\/+$/g, ''), url, title,
      description: detail ? detail.replace(/[*#_]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 400) : null,
      imageUrl: str(Array.isArray(e.image) ? e.image[0] : e.image), organizer: isRecord(org) ? str(org.name) : null,
      prizeText: null, tags: [], mode, location: mode === 'online' ? null : [str((place as Record<string, unknown>)?.name), city].filter(Boolean).join(', ') || null,
      city, country, participants: 0,
      // you can sign up until it starts
      registrationDeadline: starts, startsAt: starts, endsAt: toDate(e.endDate) ?? starts, winnersAnnounced: null, detail,
    });
  }
  return dedupeByExternalId(out);
}

async function pages(source: 'meetup' | 'luma', urls: string[]): Promise<ListingInput[]> {
  const all: ListingInput[] = [];
  for (const [i, u] of urls.entries()) {
    if (i) await sleep(PAGE_DELAY_MS * 2);
    all.push(...normalizeEvents(await politeGet<unknown>(u, { headers: { Accept: 'text/html' } }), source));
  }
  return dedupeByExternalId(all);
}

export const fetchMeetup = () =>
  pages('meetup', ['chennai', 'bangalore', 'hyderabad'].map((c) => `https://www.meetup.com/find/in--${c}/technology/`));
/** Luma has a city page for Bengaluru only; Chennai and Hyderabad show nothing there (checked 2026-12-23). */
export const fetchLuma = () => pages('luma', ['https://luma.com/bengaluru']);
