/*
 * Similar past winners. Scoring idea ported from hackvault/app.py (keyword + tag overlap), with FTS rank added.
 * Suspect 1sts (flag from import) get no place bonus and always rank below genuine winners, but are never hidden.
 */
import { and, eq, like, sql, getTableColumns, or } from 'drizzle-orm';
import type { Db } from '@/lib/jobs/heartbeat';
import { db as defaultDb } from '@/lib/db';
import { listings, pastProjects, psMatches } from '@/lib/db/schema';
import { topicsOf } from './announced';

type AnyDb = Db;

export type ScoreQuery = { terms: string[]; tags: string[]; domains: string[] };
export type ScoreTarget = {
  tags: string[];
  themes: string[];
  domain: string | null;
  place: number | null;
  suspectPlace: boolean;
  rank?: number;
};

/** Everything a list needs: not the search index, and not the write-up, which can be long. */
const { search: _search, story: _story, ...projectCols } = getTableColumns(pastProjects);
export { projectCols };
export type PastProjectRow = Omit<typeof pastProjects.$inferSelect, 'search' | 'story'>;
export type Match = { project: PastProjectRow; score: number; why: string };

const STOP = new Set(
  ('a an and are as at be but by for from has have in into is it its of on or our that the their this to we with you your will can not more all any using use based new via app apps platform '
  // words every hackathon page uses; they say nothing about the topic
  + 'hackathon hackathons hack challenge challenges event events team teams together participants participant participate registration register registrations submission submissions submit prize prizes winner winners win date dates venue edition round rounds idea ideas real-world world problem problems solution solutions build building built create innovative innovation innovators innovate students student college university institute technology national india future one time get make experience opportunity opportunities project projects person people across work working day days hours online offline join selection process application applications certificate certificates mentors mentorship judges judging criteria rules eligibility members member maximum minimum').split(' '),
);
const MAX_TERMS = 25;
const CANDIDATE_CAP = 300;
const PLACE_BONUS: Record<number, number> = { 1: 0.3, 2: 0.2, 3: 0.1 };

const norm = (s: string) => s.trim().toLowerCase();

export function extractTerms(text: string): string[] {
  const counts = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z][a-z0-9+#.-]{1,}/g) ?? []) {
    const t = w.replace(/[.-]+$/, '');
    if (t.length < 3 || STOP.has(t)) continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_TERMS).map(([t]) => t);
}

export function scoreProject(q: ScoreQuery, p: ScoreTarget): number {
  const qTags = new Set(q.tags.map(norm));
  const qDomains = new Set(q.domains.map(norm));
  const qAll = new Set([...qTags, ...q.terms.map(norm)]);
  const tagHits = new Set(p.tags.map(norm).filter((t) => qTags.has(t))).size;
  const themeHits = new Set(p.themes.map(norm).filter((t) => qAll.has(t))).size;
  const domainHit = p.domain && qDomains.has(norm(p.domain)) ? 1 : 0;
  const place = p.suspectPlace || p.place == null ? 0 : (PLACE_BONUS[p.place] ?? 0);
  return (p.rank ?? 0) + 0.5 * (tagHits + themeHits + domainHit) + place;
}

function whyText(q: ScoreQuery, p: PastProjectRow): string {
  const qs = new Set([...q.tags, ...q.domains].map(norm));
  const shared = [...new Set([...p.tags, ...p.themes, ...(p.domain ? [p.domain] : [])].filter((t) => qs.has(norm(t))))];
  return shared.length ? `Shared: ${shared.slice(0, 5).join(', ')}` : 'Similar wording';
}

async function search(q: ScoreQuery, limit: number, database: AnyDb, cap = CANDIDATE_CAP): Promise<Match[]> {
  const terms = [...new Set(q.terms.map(norm).filter(Boolean))];
  const tags = [...new Set(q.tags.map(norm).filter(Boolean))];
  const domains = [...new Set(q.domains.map(norm).filter(Boolean))];
  if (!terms.length && !tags.length && !domains.length) return [];

  const tsq = terms.length ? sql`websearch_to_tsquery('english', ${terms.join(' or ')})` : null;
  const rank = tsq ? sql<number>`ts_rank(${pastProjects.search}, ${tsq})` : sql<number>`0`;
  const conds = [
    tsq ? sql`${pastProjects.search} @@ ${tsq}` : undefined,
    tags.length ? sql`array(select lower(x) from unnest(${pastProjects.tags}) x) && ARRAY[${sql.join(tags.map((t) => sql`${t}`), sql`,`)}]::text[]` : undefined,
    tags.length ? sql`array(select lower(x) from unnest(${pastProjects.themes}) x) && ARRAY[${sql.join(tags.map((t) => sql`${t}`), sql`,`)}]::text[]` : undefined,
    domains.length ? sql`lower(${pastProjects.domain}) in (${sql.join(domains.map((d) => sql`${d}`), sql`,`)})` : undefined,
  ].filter((c): c is NonNullable<typeof c> => !!c);

  const rows = await database
    .select({ ...projectCols, rank })
    .from(pastProjects)
    .where(or(...conds))
    .orderBy(sql`${rank} desc`)
    .limit(cap);

  const scored = rows.map(({ rank: r, ...project }) => {
    const p = project as PastProjectRow;
    return { project: p, score: scoreProject(q, { ...p, rank: Number(r) || 0 }), why: whyText(q, p) };
  });
  // genuine winners first; suspect 1sts rank below them but are kept
  scored.sort((a, b) => Number(a.project.suspectPlace) - Number(b.project.suspectPlace) || b.score - a.score);
  return scored.slice(0, limit);
}

/** Free-text match against past winners. Empty text and no tags returns []. */
export async function matchText(text: string, tags: string[] = [], limit = 12, database: AnyDb = defaultDb, cap = CANDIDATE_CAP): Promise<Match[]> {
  return search({ terms: extractTerms(text), tags, domains: [] }, limit, database, cap);
}

export async function computeMatches(listingId: string, database: AnyDb = defaultDb, cap = CANDIDATE_CAP): Promise<number> {
  const [l] = await database.select().from(listings).where(eq(listings.id, listingId)).limit(1);
  if (!l) return 0;
  // most Indian listings come without tags, so read the topics off the page text; with neither, any "match" would be chance
  const domains = l.domains.length || l.tags.length ? l.domains : topicsOf(`${l.title} ${l.description ?? ''} ${l.detail ?? ''}`);
  const hasText = l.tags.length > 0 || domains.length > 0;
  const q: ScoreQuery = {
    terms: hasText ? extractTerms(`${l.title} ${l.description ?? ''} ${l.tags.join(' ')} ${l.domains.join(' ')}`) : [],
    tags: l.tags,
    domains,
  };
  const top = hasText ? await search(q, 12, database, cap) : [];
  const del = database.delete(psMatches).where(eq(psMatches.listingId, listingId));
  // matched_hash is stamped even with zero matches so the listing is not re-selected until its content changes
  const stamp = database.update(listings).set({ matchedHash: l.contentHash ?? '' }).where(eq(listings.id, listingId));
  if (!top.length) {
    await database.batch([del, stamp]);
    return 0;
  }
  await database.batch([
    del,
    database.insert(psMatches).values(
      top.map((m, i) => ({ listingId, pastProjectId: m.project.id, score: m.score, rank: i + 1, why: m.why })),
    ),
    stamp,
  ]);
  return top.length;
}

export type PendingOpts = { deadlineMs?: number; externalIdPrefix?: string };

/** Hackathon listings with text whose content_hash differs from the hash last matched (or never matched). */
export async function computeMatchesForPending(limit = 50, database: AnyDb = defaultDb, opts: PendingOpts = {}): Promise<number> {
  const started = Date.now();
  const rows = await database
    .select({ id: listings.id })
    .from(listings)
    .where(
      and(
        eq(listings.kind, 'hackathon'),
        sql`(cardinality(${listings.tags}) > 0 or cardinality(${listings.domains}) > 0 or trim(coalesce(${listings.description}, '')) <> '')`,
        sql`${listings.matchedHash} is distinct from coalesce(${listings.contentHash}, '')`,
        opts.externalIdPrefix ? like(listings.externalId, `${opts.externalIdPrefix}%`) : undefined,
      ),
    )
    .orderBy(sql`(${listings.matchedHash} is null) desc`, sql`${listings.valueScore} desc`, sql`${listings.firstSeenAt} desc`)
    .limit(limit);
  let done = 0, next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < rows.length && (opts.deadlineMs == null || Date.now() - started <= opts.deadlineMs)) {
      await computeMatches(rows[next++].id, database);
      done++;
    }
  }));
  return done;
}
