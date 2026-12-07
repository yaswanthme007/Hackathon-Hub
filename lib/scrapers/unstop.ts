import type { ListingInput, Mode } from '@/lib/listings/types';
import { politePost } from './http';
import { isRecord, num, safeUrl, str, stringList, stripHtml, toDate } from './util';

const ENDPOINT = 'https://unstop.com/api/public/opportunity/search-result';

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

export function normalizeUnstop(raw: unknown): ListingInput[] {
  const out: ListingInput[] = [];
  for (const c of extractList(raw)) {
    const title = str(c.title);
    const id = str(c.id) ?? str(c.uid);
    if (!title || !id) continue;
    const url = unstopUrl(c, id);
    if (!url) continue;

    let mode: Mode = 'online';
    if (c.type === 'offline' || c.type === 'in-person') mode = 'offline';
    else if (c.type === 'hybrid') mode = 'hybrid';
    else if (c.is_online === false) mode = 'offline';

    const city = str(c.city);
    const country = str(c.country);
    const location = mode !== 'online' ? [city, country].filter(Boolean).join(', ') || null : null;
    const regn = isRecord(c.regnRequirements) ? c.regnRequirements : {};
    const org = isRecord(c.organisation) ? str(c.organisation.name) : str(c.organisation);
    const tags = [...stringList(c.required_skills ?? c.skills), ...stringList(c.tags)];

    out.push({
      source: 'unstop',
      externalId: id,
      url,
      title,
      description: stripHtml(c.short_description, 400),
      imageUrl: str(c.cover_image),
      organizer: str(c.organisation_title) ?? org,
      prizeText: str(c.prizes),
      tags: [...new Set(tags)],
      mode,
      location,
      city,
      country,
      participants: num(c.registrations_count),
      registrationDeadline: toDate(regn.end_regn_dt) ?? toDate(c.application_deadline),
      startsAt: toDate(c.start_date),
      endsAt: toDate(c.end_date),
      winnersAnnounced: null,
    });
  }
  return out;
}

export async function fetchUnstop(): Promise<ListingInput[]> {
  try {
    // Identifying User-Agent only (enforced by politePost); no browser-like headers.
    const data = await politePost<unknown>(ENDPOINT, {
      opportunity: 'hackathon',
      page: 1,
      size: 300,
      filters: { status: ['open', 'upcoming'] },
    });
    return normalizeUnstop(data);
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 403) throw new Error('unstop: blocked (HTTP 403)');
    throw err;
  }
}
