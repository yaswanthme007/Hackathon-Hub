import type { ListingInput } from '@/lib/listings/types';
import { formatInr, maxAmountInr } from '@/lib/value/money';
import { politePost, sleep } from './http';
import { PAGE_DELAY_MS, dedupeByExternalId, isRecord, htmlToText, num, safeUrl, str, stringList, stripHtml, toDate } from './util';

const PAGE = 50;
const MAX = 300;

export function normalizeDevfolio(raw: unknown): ListingInput[] {
  if (!isRecord(raw) || !isRecord(raw.hits) || !Array.isArray(raw.hits.hits)) return [];
  const out: ListingInput[] = [];
  for (const hit of raw.hits.hits) {
    const s = isRecord(hit) && isRecord(hit._source) ? hit._source : null;
    if (!s) continue;
    const slug = str(s.slug);
    const title = str(s.name);
    if (!slug || !title) continue;
    const url = safeUrl(`https://${slug}.devfolio.co`);
    if (!url) continue;

    const setting = isRecord(s.hackathon_setting) ? s.hackathon_setting : {};
    const online = s.is_online !== false;
    const detail = stripHtml(s.desc, 6000);
    // Devfolio has no prize total, so read the amount written next to the word "prize"
    const cash = maxAmountInr(detail, /prize|bount|reward|\bwin\b|\bpool\b/i);

    out.push({
      source: 'devfolio',
      externalId: slug,
      url,
      title,
      description: str(s.tagline) ?? stripHtml(s.desc, 400),
      imageUrl: str(s.cover_img),
      organizer: str(s.hosted_by),
      prizeText: cash ? formatInr(cash) : null,
      tags: stringList(s.themes),
      mode: online ? 'online' : 'offline',
      location: online ? null : str(s.location),
      city: str(s.city),
      country: str(s.country),
      participants: num(s.participants_count),
      registrationDeadline: toDate(setting.reg_ends_at),
      startsAt: toDate(s.starts_at),
      endsAt: toDate(s.ends_at),
      winnersAnnounced: typeof setting.winner_announced === 'boolean' ? setting.winner_announced : null,
      detail: htmlToText(s.desc, 6000),
      prizeInr: cash,
      career: /\b(ppo|ppi|pre[- ]?placement|internship (?:offer|opportunit)\w*|job offers?|interview opportunit\w*)\b/i.test(detail ?? ''),
    });
  }
  return out;
}

export async function fetchDevfolio(): Promise<ListingInput[]> {
  const all: ListingInput[] = [];
  for (let from = 0; from < MAX; from += PAGE) {
    const data = await politePost<unknown>('https://api.devfolio.co/api/search/hackathons', {
      type: 'application_open',
      from,
      size: PAGE,
    });
    const hits = isRecord(data) && isRecord(data.hits) && Array.isArray(data.hits.hits) ? data.hits.hits.length : 0;
    all.push(...normalizeDevfolio(data));
    if (hits < PAGE) break;
    if (from + PAGE < MAX) await sleep(PAGE_DELAY_MS);
  }
  return dedupeByExternalId(all);
}
