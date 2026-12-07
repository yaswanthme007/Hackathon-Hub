import type { ListingInput } from '@/lib/listings/types';
import { politeGet, sleep } from './http';
import { isRecord, num, safeUrl, str, stringList, stripHtml } from './util';

/**
 * Devpost gives a human range like "Nov 14 - Dec 15, 2025", "Dec 05 - 26, 2026"
 * or "Dec 02, 2025 - Feb 10, 2026".
 */
export function parseDevpostDates(raw: string | null | undefined): { start: Date | null; end: Date | null } {
  const none = { start: null, end: null };
  if (!raw) return none;
  const parts = raw.split(/\s+-\s+/);
  if (parts.length !== 2) return none;

  let left = parts[0].trim();
  let right = parts[1].trim();
  // "Dec 05 - 26, 2026": right side lacks a month, borrow it from the left.
  if (/^\d/.test(right)) {
    const month = left.match(/^[A-Za-z]+/)?.[0];
    if (month) right = `${month} ${right}`;
  }
  const rightYear = right.match(/\b(20\d{2})\b/)?.[1];
  if (rightYear && !/\b20\d{2}\b/.test(left)) left = `${left}, ${rightYear}`;

  let start = Date.parse(left);
  const end = Date.parse(right);
  // Year-crossing range ("Dec 28 - Jan 05, 2027"): start belongs to the previous year.
  if (!Number.isNaN(start) && !Number.isNaN(end) && start > end) {
    const back = new Date(start);
    back.setFullYear(back.getFullYear() - 1);
    start = back.getTime();
  }
  return {
    start: Number.isNaN(start) ? null : new Date(start),
    end: Number.isNaN(end) ? null : new Date(end),
  };
}

export function normalizeDevpost(raw: unknown): ListingInput[] {
  if (!isRecord(raw) || !Array.isArray(raw.hackathons)) return [];
  const out: ListingInput[] = [];
  for (const c of raw.hackathons) {
    if (!isRecord(c)) continue;
    const title = str(c.title);
    const id = str(c.id);
    const url = safeUrl(str(c.url));
    if (!title || !id || !url) continue;

    const loc = isRecord(c.displayed_location) ? str(c.displayed_location.location) : null;
    const online = !loc || /online/i.test(loc);
    const { start, end } = parseDevpostDates(str(c.submission_period_dates));
    const thumb = str(c.thumbnail_url);

    out.push({
      source: 'devpost',
      externalId: id,
      url,
      title,
      description: stripHtml(c.tagline ?? c.description, 400),
      imageUrl: thumb ? (thumb.startsWith('//') ? `https:${thumb}` : thumb) : null,
      organizer: str(c.organization_name),
      prizeText: stripHtml(c.prize_amount),
      tags: stringList(c.themes),
      mode: online ? 'online' : 'offline',
      location: online ? null : loc,
      city: null,
      country: null,
      participants: num(c.registrations_count),
      // Devpost has no separate registration deadline; submissions close at end.
      registrationDeadline: end,
      startsAt: start,
      endsAt: end,
      winnersAnnounced: typeof c.winners_announced === 'boolean' ? c.winners_announced : null,
    });
  }
  return out;
}

export async function fetchDevpost(): Promise<ListingInput[]> {
  const all: ListingInput[] = [];
  for (let page = 1; page <= 3; page++) {
    const data = await politeGet<unknown>('https://devpost.com/api/hackathons', {
      params: { 'status[]': 'open', order_by: 'recently-added', per_page: 50, page },
    });
    const items = normalizeDevpost(data);
    if (items.length === 0) break;
    all.push(...items);
    if (page < 3) await sleep(600);
  }
  return all;
}
