import type { ListingInput, Mode } from '@/lib/listings/types';
import { INR_PER_USD, formatInr } from '@/lib/value/money';
import { politeGet, sleep } from './http';
import { PAGE_DELAY_MS, dedupeByExternalId, isRecord, htmlToText, num, safeUrl, str, stringList, stripHtml, toDate } from './util';

const ENDPOINT = 'https://unstop.com/api/public/opportunity/search-result';
const PER_PAGE = 100;
const MAX_PAGES = 5;
const CAREER = /\b(ppo|ppi|pre[- ]?placement|internships?|job offers?|interview)\b/i;

export function extractList(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data.filter(isRecord);
  if (isRecord(data)) {
    for (const key of ['data', 'results', 'opportunities', 'hackathons', 'competitions']) {
      const val = data[key];
      if (Array.isArray(val) && val.length > 0) return val.filter(isRecord);
      if (isRecord(val)) {
        const inner = extractList(val);
        if (inner.length > 0) return inner;
      }
    }
  }
  return [];
}

function unstopUrl(c: Record<string, unknown>, id: string): string | null {
  const given = str(c.public_url) ?? str(c.seo_url);
  if (given) {
    return safeUrl(/^https?:\/\//i.test(given) ? given : `https://unstop.com/${given.replace(/^\/+/, '')}`);
  }
  return safeUrl(`https://unstop.com/hackathons/${str(c.slug) ?? id}`);
}

/** Unstop lists each prize as a row; the total is the sum of the cash rows. */
function readPrizes(v: unknown): { text: string | null; inr: number | null; career: boolean } {
  if (typeof v === 'string') return { text: str(v), inr: null, career: CAREER.test(v) };
  const rows = Array.isArray(v) ? v.filter(isRecord) : [];
  let inr = 0;
  let career = false;
  for (const p of rows) {
    inr += num(p.cash) * (str(p.currencyCode) === 'USD' ? INR_PER_USD : 1);
    career ||= num(p.pre_placement_internship) > 0 || num(p.pre_placement_opportunity) > 0 || CAREER.test(`${str(p.others) ?? ''} ${str(p.rank) ?? ''}`);
  }
  inr = Math.min(2_000_000_000, Math.round(inr));
  return { text: inr ? formatInr(inr) : null, inr: inr || null, career };
}

function readMode(c: Record<string, unknown>): Mode {
  for (const v of [c.region, c.type]) {
    if (v === 'online' || v === 'offline' || v === 'hybrid') return v;
    if (v === 'in-person') return 'offline';
  }
  return c.is_online === false ? 'offline' : 'online';
}

export function normalizeUnstop(raw: unknown): ListingInput[] {
  const out: ListingInput[] = [];
  for (const c of extractList(raw)) {
    const title = str(c.title);
    const id = str(c.id) ?? str(c.uid);
    if (!title || !id) continue;
    const url = unstopUrl(c, id);
    if (!url) continue;

    const mode = readMode(c);
    const addr = isRecord(c.address_with_country_logo) ? c.address_with_country_logo : {};
    const city = str(c.city) ?? str(addr.city);
    const country = str(c.country) ?? (isRecord(addr.country) ? str(addr.country.name) : null);
    const location = mode !== 'online' ? [city, country].filter(Boolean).join(', ') || null : null;
    const regn = isRecord(c.regnRequirements) ? c.regnRequirements : {};
    const org = isRecord(c.organisation) ? str(c.organisation.name) : str(c.organisation);
    const tags = [...stringList(c.required_skills ?? c.skills), ...stringList(c.tags)];
    const prizes = readPrizes(c.prizes);
    const detail = stripHtml(c.details, 6000);

    out.push({
      source: 'unstop',
      externalId: id,
      url,
      title,
      description: stripHtml(c.short_description, 400) ?? (detail ? detail.slice(0, 400) : null),
      imageUrl: str(c.cover_image) ?? str(c.logoUrl2),
      organizer: str(c.organisation_title) ?? org,
      prizeText: prizes.text,
      tags: [...new Set(tags)].slice(0, 12),
      mode,
      location,
      city,
      country,
      participants: num(c.registrations_count ?? c.registerCount),
      registrationDeadline: toDate(regn.end_regn_dt) ?? toDate(c.application_deadline),
      startsAt: toDate(c.start_date),
      endsAt: toDate(c.end_date),
      winnersAnnounced: null,
      detail: htmlToText(c.details, 6000),
      prizeInr: prizes.inr,
      career: prizes.career,
    });
  }
  return out;
}

export async function fetchUnstop(): Promise<ListingInput[]> {
  const all: ListingInput[] = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const data = await politeGet<unknown>(ENDPOINT, {
        params: { opportunity: 'hackathons', oppstatus: 'open', per_page: PER_PAGE, page },
      });
      all.push(...normalizeUnstop(data));
      const last = isRecord(data) && isRecord(data.data) ? num(data.data.last_page) : 1;
      if (page >= last) break;
      await sleep(PAGE_DELAY_MS);
    }
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 403) throw new Error('unstop: blocked (HTTP 403)');
    throw err;
  }
  return dedupeByExternalId(all);
}
