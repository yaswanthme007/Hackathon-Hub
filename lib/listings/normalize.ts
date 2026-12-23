import { createHash } from 'node:crypto';
import type { Listing, NewListing } from '@/lib/db/schema';
import { INR_PER_USD } from '@/lib/value/money';
import type { ListingInput } from './types';

const DEADLINE_THRESHOLD_MS = 5 * 60 * 1000;

export function normalizeUrl(raw: string): string {
  const u = new URL(raw.trim());
  const path = u.pathname.replace(/\/+$/, '');
  return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${path}`;
}

function stableStringify(v: unknown): string {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

export function contentHash(l: ListingInput): string {
  const { participants: _p, ...rest } = l;
  void _p;
  return createHash('sha256').update(stableStringify(rest)).digest('hex');
}

export function parsePrizeUsd(text: string | null): number | null {
  if (!text) return null;
  const toNum = (s: string) => parseFloat(s.replace(/,/g, ''));
  const usd = text.match(/(?:\$|\bUSD\b)\s*(\d[\d,]*(?:\.\d+)?)/i);
  if (usd) return Math.round(toNum(usd[1]));
  const inr = text.match(/(?:₹|\bINR\b|\bRs\b\.?)\s*(\d[\d,]*(?:\.\d+)?)/i);
  if (inr) {
    const v = Math.round(toNum(inr[1]) / INR_PER_USD / 100) * 100;
    return v > 0 ? v : null;
  }
  return null;
}

type Change = {
  field: 'registration_deadline' | 'starts_at' | 'ends_at' | 'winners_announced';
  old: string | null;
  new: string | null;
  kind: 'deadline_moved' | 'results_posted';
};

export function diffListing(stored: Listing, incoming: ListingInput): { patch: Partial<NewListing>; changes: Change[] } {
  const patch: Record<string, unknown> = {};
  const changes: Change[] = [];

  const plain = ['url', 'title', 'description', 'imageUrl', 'organizer', 'prizeText', 'mode', 'location', 'city', 'country', 'participants', 'detail', 'prizeInr', 'career', 'opensExpectedAt'] as const;
  for (const k of plain) {
    const nv = incoming[k];
    if (nv === null || nv === undefined) continue;
    // 0 participants means "unknown" when we already have a positive stored value
    if (k === 'participants' && nv === 0 && (stored.participants ?? 0) > 0) continue;
    const ov = stored[k];
    if (ov instanceof Date && nv instanceof Date ? ov.getTime() !== nv.getTime() : ov !== nv) patch[k] = nv;
  }
  const storedTags = stored.tags ?? [];
  // empty incoming tags mean "unknown" when stored tags exist
  const tagsUnknown = incoming.tags.length === 0 && storedTags.length > 0;
  if (!tagsUnknown && JSON.stringify(storedTags) !== JSON.stringify(incoming.tags)) patch.tags = incoming.tags;

  const dates = [
    ['registrationDeadline', 'registration_deadline'],
    ['startsAt', 'starts_at'],
    ['endsAt', 'ends_at'],
  ] as const;
  for (const [key, field] of dates) {
    const nv = incoming[key];
    if (!nv) continue;
    const ov = stored[key];
    if (ov && Math.abs(nv.getTime() - ov.getTime()) < DEADLINE_THRESHOLD_MS) continue;
    patch[key] = nv;
    if (ov) changes.push({ field, kind: 'deadline_moved', old: ov.toISOString(), new: nv.toISOString() });
  }

  if (incoming.winnersAnnounced !== null && incoming.winnersAnnounced !== stored.winnersAnnounced) {
    patch.winnersAnnounced = incoming.winnersAnnounced;
    if (incoming.winnersAnnounced && !stored.winnersAnnounced) {
      changes.push({ field: 'winners_announced', kind: 'results_posted', old: String(stored.winnersAnnounced), new: 'true' });
    }
  }

  return { patch: patch as Partial<NewListing>, changes };
}
