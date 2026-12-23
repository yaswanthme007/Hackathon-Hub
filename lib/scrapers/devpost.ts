import type { ListingInput } from '@/lib/listings/types';
import { maxAmountInr } from '@/lib/value/money';
import { politeGet, sleep } from './http';
import { PAGE_DELAY_MS, dedupeByExternalId, isRecord, num, safeUrl, str, stringList, stripHtml } from './util';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function parsePart(p: string): { m: number; d: number; y: number | null } | null {
  const x = p.trim().match(/^([A-Za-z]{3,})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/);
  if (!x) return null;
  const m = MONTHS.indexOf(x[1].slice(0, 3).toLowerCase());
  const d = parseInt(x[2], 10);
  if (m < 0 || d < 1 || d > 31) return null;
  return { m, d, y: x[3] ? parseInt(x[3], 10) : null };
}

/**
 * Devpost gives a human range like "Nov 14 - Dec 15, 2025", "Dec 05 - 26, 2026"
 * or "Dec 02, 2025 - Feb 10, 2026". Dates are interpreted in UTC (start 00:00, end 23:59:59.999) so the
 * result does not depend on the server's timezone.
 */
export function parseDevpostDates(raw: string | null | undefined): { start: Date | null; end: Date | null } {
  const none = { start: null, end: null };
  if (!raw) return none;
  const parts = raw.split(/\s+-\s+/);
  if (parts.length !== 2) return none;

  let right = parts[1].trim();
  // "Dec 05 - 26, 2026": right side lacks a month, borrow it from the left.
  if (/^\d/.test(right)) {
    const month = parts[0].trim().match(/^[A-Za-z]+/)?.[0];
    if (month) right = `${month} ${right}`;
  }
  const l = parsePart(parts[0]);
  const r = parsePart(right);
  const rightYear = r?.y ?? null;
  const toDate = (v: { m: number; d: number }, y: number) => {
    const t = new Date(Date.UTC(y, v.m, v.d));
    return t.getUTCMonth() === v.m ? t : null; // rejects e.g. Feb 31
  };
  const end = r && rightYear !== null ? toDate(r, rightYear) : null;
  let start: Date | null = null;
  if (l) {
    const y = l.y ?? rightYear;
    start = y !== null ? toDate(l, y) : null;
    // Year-crossing range ("Dec 28 - Jan 05, 2027"): start belongs to the previous year.
    if (start && end && l.y === null && start.getTime() > end.getTime()) {
      start = toDate(l, y! - 1);
    }
  }
  // Inclusive end date: the event/submissions run through the end of that UTC day.
  const endOfDay = end ? new Date(end.getTime() + 86_400_000 - 1) : null;
  return { start, end: endOfDay };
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
      prizeText: stripHtml(c.prize_amount)?.replace(/([$€£₹])\s+/, '$1') ?? null,
      prizeInr: maxAmountInr(stripHtml(c.prize_amount)),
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
    if (page < 3) await sleep(PAGE_DELAY_MS);
  }
  return dedupeByExternalId(all);
}
