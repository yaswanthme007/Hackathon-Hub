import { normalizeUrl } from '@/lib/listings/normalize';
import { decodeEntities } from '@/lib/text/entities';

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function str(v: unknown): string | null {
  if (typeof v === 'string') {
    const t = v.trim();
    return t || null;
  }
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

export function num(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseInt(v, 10) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function toDate(v: unknown): Date | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  if (v === '') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function stripHtml(html: unknown, max?: number): string | null {
  if (typeof html !== 'string') return null;
  let text = decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  if (max && text.length > max) text = text.slice(0, max);
  return text || null;
}

/** Like stripHtml, but paragraphs and list items keep their own lines, for text somebody will read. */
export function htmlToText(html: unknown, max?: number): string | null {
  if (typeof html !== 'string') return null;
  const lined = html.replace(/\s+/g, ' ').replace(/<li\b[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/(?:p|div|h[1-6]|ul|ol|tr|table|section)>/gi, '\n').replace(/<[^>]*>/g, ' ');
  const text = decodeEntities(lined).replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\n+(?=• )/g, '\n').trim();
  return (max ? text.slice(0, max) : text) || null;
}

/** normalizeUrl that returns null instead of throwing; only https URLs are accepted. */
export function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = normalizeUrl(raw);
    return u.startsWith('https://') ? u : null;
  } catch {
    return null;
  }
}

export function stringList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    const s = typeof x === 'string' ? str(x) : isRecord(x) ? str(x.name) : null;
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** Minimum polite delay between paged requests to one host. */
export const PAGE_DELAY_MS = 750;

/** Keep the first listing per externalId (a duplicate in one upsert batch breaks ON CONFLICT). */
export function dedupeByExternalId<T extends { externalId: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.externalId) ? false : (seen.add(i.externalId), true)));
}
