import { and, eq, gte, isNull, ne, or, sql } from 'drizzle-orm';
import { db as defaultDb } from '@/lib/db';
import { listings, userListings } from '@/lib/db/schema';
import type { Db } from '@/lib/jobs/heartbeat';
import { scoreListing } from './score';

const DAY = 86_400_000;
const CHUNK = 100;

/** "Hack The Future 3.0!" and "hack the future 3.0" are the same event on two sites. */
export const titleKey = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

const REPEATS = 3;
/** Organisers with several open listings whose only pull is a promised internship: volume, not value. */
export function repeatOrganisers(rows: { organizer: string | null; reasons: { kind: string }[]; tier: string }[]): Set<string> {
  const n = new Map<string, number>();
  for (const r of rows) {
    const org = r.organizer?.trim().toLowerCase();
    if (org && r.tier !== 'hidden' && r.reasons.length === 1 && r.reasons[0].kind === 'career') n.set(org, (n.get(org) ?? 0) + 1);
  }
  return new Set([...n].filter(([, c]) => c >= REPEATS).map(([o]) => o));
}

type DupRow = { id: string; title: string; source: string; valueScore: number; tracked: boolean; endsAt: Date | null; registrationDeadline: Date | null };

/** Maps each duplicate to the copy to show: the tracked one, else the better scored, else the stable first id. */
export function findDuplicates(rows: DupRow[]): Map<string, string> {
  const groups = new Map<string, DupRow[]>();
  for (const r of rows) {
    const k = titleKey(r.title);
    if (k.length >= 6) groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const dup = new Map<string, string>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const sorted = [...g].sort((a, b) => Number(b.tracked) - Number(a.tracked) || b.valueScore - a.valueScore || a.id.localeCompare(b.id));
    const [keep, ...rest] = sorted;
    for (const r of rest) {
      if (r.source === keep.source || r.tracked) continue; // one site may run same-named editions
      const a = (r.endsAt ?? r.registrationDeadline)?.getTime();
      const b = (keep.endsAt ?? keep.registrationDeadline)?.getTime();
      if (a && b && Math.abs(a - b) > 14 * DAY) continue;
      dup.set(r.id, keep.id);
    }
  }
  return dup;
}

export async function refreshValues(database: Db = defaultDb, now = new Date()): Promise<{ scored: number; changed: number }> {
  const rows = await database
    .select({
      id: listings.id, source: listings.source, kind: listings.kind, title: listings.title, organizer: listings.organizer,
      description: listings.description, detail: listings.detail, prizeInr: listings.prizeInr, career: listings.career,
      mode: listings.mode, location: listings.location, city: listings.city, country: listings.country, ai: listings.ai,
      endsAt: listings.endsAt, registrationDeadline: listings.registrationDeadline,
      valueScore: listings.valueScore, valueTier: listings.valueTier, valueReasons: listings.valueReasons,
      valueFlags: listings.valueFlags, dupOf: listings.dupOf,
      tracked: sql<boolean>`exists (select 1 from ${userListings} where ${userListings.listingId} = ${listings.id})`,
    })
    .from(listings)
    .where(and(ne(listings.source, 'manual'), or(isNull(listings.endsAt), gte(listings.endsAt, new Date(now.getTime() - DAY)))));

  const scored = rows.map((r) => ({ r, v: scoreListing(r, r.ai) }));
  const repeat = repeatOrganisers(scored.map(({ r, v }) => ({ organizer: r.organizer, reasons: v.reasons, tier: v.tier })));
  for (const { r, v } of scored) {
    if (v.reasons.length === 1 && v.reasons[0].kind === 'career' && r.ai?.career !== true && repeat.has(r.organizer?.trim().toLowerCase() ?? '')) {
      v.tier = 'hidden';
      v.flags.push('repeat_organiser');
    }
  }
  const dups = findDuplicates(scored.map(({ r, v }) => ({ ...r, valueScore: v.score })));
  const updates = scored.flatMap(({ r, v }) => {
    const dupOf = dups.get(r.id) ?? null;
    const same =
      r.valueScore === v.score && r.valueTier === v.tier && r.dupOf === dupOf &&
      JSON.stringify(r.valueReasons) === JSON.stringify(v.reasons) && r.valueFlags.join() === v.flags.join();
    if (same) return [];
    return [database.update(listings).set({ valueScore: v.score, valueTier: v.tier, valueReasons: v.reasons, valueFlags: v.flags, dupOf }).where(eq(listings.id, r.id))];
  });
  for (let i = 0; i < updates.length; i += CHUNK) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await database.batch(updates.slice(i, i + CHUNK) as any);
  }
  return { scored: rows.length, changed: updates.length };
}
