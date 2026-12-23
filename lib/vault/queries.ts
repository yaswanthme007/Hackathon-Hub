import { and, asc, desc, eq, gt, isNull, ne, or, sql, count, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { listings, matchRequests, milestones, pastProjects, psMatches, userListings } from '@/lib/db/schema';
import { listingCols } from '@/lib/listings/columns';
import type { Stage } from '@/lib/pipeline/queries';
import { isUuid, type ChatLink } from '@/lib/pipeline/schemas';
import { listMilestones } from '@/lib/milestones/queries';
import { safeFetchText } from '@/lib/net/safeFetch';
import { relation, type Relation } from '@/lib/vault/events';
import { extractTerms, projectCols, type Match, type PastProjectRow } from '@/lib/vault/match';
import { fetchStory, storySource, toBlocks, type Block } from '@/lib/vault/story';
import type { Verified } from '@/lib/vault/types';

export const MAX_PAGE_SIZE = 50;
export const MATCH_DAILY_LIMIT = 10;

export type WinnerCard = {
  uid: string;
  title: string;
  tagline: string | null;
  hackathonName: string | null;
  company: string | null;
  year: number | null;
  place: number | null;
  prizeLabel: string | null;
  suspectPlace: boolean;
  award: string | null;
  verified: Verified | null;
  tags: string[];
  team: string[];
  links: { project: string | null; announcement: string | null; github: string | null; demo: string | null; video: string | null };
  score: number | null;
};

export function toCard(p: PastProjectRow, score: number | null): WinnerCard {
  return {
    uid: p.uid,
    title: p.title,
    tagline: p.tagline,
    hackathonName: p.hackathonName,
    company: p.company,
    year: p.year,
    place: p.place,
    prizeLabel: p.prizeLabel,
    suspectPlace: p.suspectPlace,
    award: p.award,
    verified: p.verified,
    tags: p.tags,
    team: p.team,
    links: { project: p.sourceUrl === p.announcement ? null : p.sourceUrl, announcement: p.announcement, github: p.github, demo: p.demo, video: p.video },
    score,
  };
}

export const matchCards = (ms: Match[]) => ms.map((m) => toCard(m.project, Math.round(m.score * 1000) / 1000));

const visibleTo = (userId: string | null): SQL =>
  userId ? or(ne(listings.source, 'manual'), eq(listings.createdBy, userId))! : ne(listings.source, 'manual');


export async function getListingDetail(userId: string | null, id: string) {
  if (!isUuid(id)) return null;
  const [listing] = await db.select({ ...listingCols, detail: listings.detail }).from(listings).where(and(eq(listings.id, id), visibleTo(userId))).limit(1);
  if (!listing) return null;
  let ms;
  if (userId) ms = await listMilestones(userId, id);
  else {
    const rows = await db.select().from(milestones).where(and(eq(milestones.listingId, id), isNull(milestones.userId))).orderBy(asc(milestones.dueAt));
    ms = rows.map((m) => ({
      id: m.id, kind: m.kind, name: m.name, dueAt: m.dueAt.toISOString(), tz: m.tz,
      isEstimated: m.isEstimated, origin: m.origin, shared: true, done: false,
    }));
  }
  let tracked: { stage: Stage; notes: string | null; chatLinks: ChatLink[]; muted: boolean } | null = null;
  if (userId) {
    const [t] = await db.select({ stage: userListings.stage, notes: userListings.notes, chatLinks: userListings.chatLinks, muted: userListings.muted }).from(userListings)
      .where(and(eq(userListings.userId, userId), eq(userListings.listingId, id))).limit(1);
    tracked = t ? { ...t, chatLinks: (t.chatLinks ?? []) as ChatLink[] } : null;
  }
  return { listing, milestones: ms ?? [], tracked };
}

/** Stored matches only (never computed on request). null = listing not visible. */
export async function getListingWinners(userId: string | null, id: string): Promise<WinnerCard[] | null> {
  if (!isUuid(id)) return null;
  const [l] = await db.select({ id: listings.id }).from(listings).where(and(eq(listings.id, id), visibleTo(userId))).limit(1);
  if (!l) return null;
  const rows = await db
    .select({ p: projectCols, score: psMatches.score })
    .from(psMatches)
    .innerJoin(pastProjects, eq(pastProjects.id, psMatches.pastProjectId))
    .where(eq(psMatches.listingId, id))
    .orderBy(desc(psMatches.score), asc(psMatches.rank));
  return rows.map((r) => toCard(r.p as PastProjectRow, Math.round(r.score * 1000) / 1000));
}

/** Rows we could not check, and prizes for a blog post or a mention, come after real wins. */
const weakLast = sql`(${pastProjects.verified} is not distinct from 'unconfirmed' or (${pastProjects.place} is null and coalesce(${pastProjects.award}, '') ~* '^[^;]*(blog post|honou?rable|feedback)[^;]*$')) asc`;

/** Every word must match; when nothing has them all, any word will do. */
async function looser(q: string): Promise<{ q: string; loose: boolean }> {
  const words = extractTerms(q);
  if (words.length < 2) return { q, loose: false };
  const [hit] = await db.select({ id: pastProjects.id }).from(pastProjects).where(sql`${pastProjects.search} @@ websearch_to_tsquery('english', ${q})`).limit(1);
  return hit ? { q, loose: false } : { q: words.join(' or '), loose: true };
}

export type ListingProject = WinnerCard & { from: Relation | null };
export type ListingProjects = { items: ListingProject[]; /** no project had every word, so these have some of them */ loose: boolean; /** nothing from this organiser, so these are recent first places elsewhere */ elsewhere: boolean; total: number; page: number; limit: number; company: string | null };
export const listingProjectsSchema = z.object({
  q: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().max(200).optional()),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(10),
});

/** Past projects to read from one hackathon's page. Without words: this event, its earlier editions and the same organiser, closest
 *  to the listing's topic first. With words: every project that matches, those same groups first. null = listing not visible. */
export async function getListingProjects(userId: string | null, id: string, ask: z.infer<typeof listingProjectsSchema>): Promise<ListingProjects | null> {
  if (!isUuid(id)) return null;
  const [[l], events] = await Promise.all([
    db.select({ title: listings.title, organizer: listings.organizer, url: listings.url, tags: listings.tags, description: listings.description })
      .from(listings).where(and(eq(listings.id, id), visibleTo(userId))).limit(1),
    db.selectDistinct({ hackathonName: pastProjects.hackathonName, hackathonUrl: pastProjects.hackathonUrl, company: pastProjects.company }).from(pastProjects),
  ]);
  if (!l) return null;
  const wide = ask.q ? await looser(ask.q) : null;
  const q = { ...ask, q: wide?.q };
  const related = events.map((e) => ({ ...e, rel: relation(l, e) })).filter((e) => e.rel && e.hackathonName);
  const named = (rel: Relation) => [...new Set(related.filter((e) => e.rel === rel).map((e) => e.hackathonName!))];
  const isIn = (xs: string[]) => (xs.length ? sql`${pastProjects.hackathonName} in (${sql.join(xs.map((x) => sql`${x}`), sql`, `)})` : sql`false`);
  const tier = sql<number>`case when ${isIn(named('same'))} then 0 when ${isIn(named('edition'))} then 1 when ${isIn(named('organiser'))} then 2 else 3 end`;
  const elsewhere = !q.q && !related.length;
  const topic = extractTerms(`${l.title} ${l.tags.join(' ')} ${l.description ?? ''}`).join(' or ');
  const words = q.q ?? topic;
  const rank = words ? sql`ts_rank(${pastProjects.search}, websearch_to_tsquery('english', ${words})) desc` : sql`1`;
  const where = q.q ? sql`${pastProjects.search} @@ websearch_to_tsquery('english', ${q.q})` 
    : elsewhere ? sql`${pastProjects.place} = 1 and not ${pastProjects.suspectPlace} and ${pastProjects.verified} is distinct from 'unconfirmed'` : sql`${tier} < 3`;
  const [rows, [tot]] = await Promise.all([
    db.select({ ...projectCols, tier }).from(pastProjects).where(where)
      .orderBy(sql`${tier} asc`, weakLast, ...(elsewhere ? [desc(sql`coalesce(${pastProjects.year}, 0)`)] : []), rank, sql`${pastProjects.place} asc nulls last`, desc(sql`coalesce(${pastProjects.year}, 0)`), asc(pastProjects.uid))
      .limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ n: count() }).from(pastProjects).where(where),
  ]);
  const FROM: (Relation | null)[] = ['same', 'edition', 'organiser', null];
  return {
    items: rows.map(({ tier: t, ...p }) => ({ ...toCard(p, null), from: FROM[Number(t)] ?? null })),
    loose: wide?.loose ?? false, elsewhere, total: Number(tot?.n ?? 0), page: q.page, limit: q.limit, company: related.find((e) => e.rel === 'organiser')?.company ?? null,
  };
}

const emptyToUndef = (v: unknown) => (v === '' ? undefined : v);
export const projectsQuerySchema = z.object({
  q: z.preprocess(emptyToUndef, z.string().trim().max(200).optional()),
  tag: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  domain: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  company: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  hackathon: z.preprocess(emptyToUndef, z.string().trim().max(200).optional()),
  year: z.preprocess(emptyToUndef, z.coerce.number().int().min(1990).max(2100).optional()),
  place: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).max(100).optional()),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(24),
});
export type ProjectsQuery = z.infer<typeof projectsQuerySchema>;

export async function browseProjects(q: ProjectsQuery) {
  const conds: SQL[] = [];
  const wide = q.q ? await looser(q.q) : null;
  const tsq = wide ? sql`websearch_to_tsquery('english', ${wide.q})` : null;
  if (tsq) conds.push(sql`${pastProjects.search} @@ ${tsq}`);
  if (q.tag) conds.push(sql`lower(${q.tag}) = ANY(array(select lower(x) from unnest(${pastProjects.tags}) x))`);
  if (q.domain) conds.push(sql`lower(${pastProjects.domain}) = lower(${q.domain})`);
  if (q.company) conds.push(sql`lower(${pastProjects.company}) = lower(${q.company})`);
  if (q.hackathon) conds.push(eq(pastProjects.hackathonName, q.hackathon));
  if (q.year) conds.push(eq(pastProjects.year, q.year));
  if (q.place) conds.push(eq(pastProjects.place, q.place));
  const where = conds.length ? and(...conds) : undefined;
  const order = tsq
    ? [sql`ts_rank(${pastProjects.search}, ${tsq}) desc`, asc(pastProjects.uid)]
    : [weakLast, desc(sql`coalesce(${pastProjects.year}, 0)`), sql`${pastProjects.place} asc nulls last`, asc(pastProjects.uid)];
  const [rows, [tot]] = await Promise.all([
    db.select(projectCols).from(pastProjects).where(where).orderBy(...order).limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ n: count() }).from(pastProjects).where(where),
  ]);
  return { items: rows.map((r) => toCard(r as PastProjectRow, null)), loose: wide?.loose ?? false, total: Number(tot?.n ?? 0), page: q.page, limit: q.limit };
}

export async function getProject(uid: string): Promise<WinnerCard | null> {
  const [r] = await db.select(projectCols).from(pastProjects).where(eq(pastProjects.uid, uid)).limit(1);
  return r ? toCard(r, null) : null;
}

export type Story = { blocks: Block[]; label: string; page: string };
const DAY = 86_400_000;

/** The team's own write-up, fetched the first time somebody opens it and kept. null = the project has none we can show here. */
export async function getStory(uid: string, get: (url: string) => Promise<{ status: number; text: string }> = (u) => safeFetchText(u, { timeoutMs: 8000, maxBytes: 400_000 })): Promise<Story | null> {
  const [r] = await db.select({ sourceUrl: pastProjects.sourceUrl, github: pastProjects.github, story: pastProjects.story, storyAt: pastProjects.storyAt })
    .from(pastProjects).where(eq(pastProjects.uid, uid)).limit(1);
  const src = r && storySource(r);
  if (!src) return null;
  let text = r.story;
  if (Date.now() - (r.storyAt?.getTime() ?? 0) > (r.story ? 90 : 7) * DAY) {
    const fresh = await fetchStory(src, get);
    if (fresh !== undefined) {
      text = fresh ?? r.story; // a page that has since gone does not take away what we already have
      await db.update(pastProjects).set({ story: text, storyAt: new Date() }).where(eq(pastProjects.uid, uid));
    }
  }
  if (!text) return null;
  const blocks = toBlocks(text, src.urls[0].startsWith('https://raw.') ? src.urls[0] : src.page);
  return blocks.length ? { blocks, label: src.label, page: src.page } : null;
}

export const matchBodySchema = z.object({
  text: z.string().trim().min(1).max(2000),
  tags: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
});

/** Seconds until the oldest request in the rolling 24h window expires, or 0 if under the limit. */
export async function matchRetryAfter(userId: string, database: typeof db = db): Promise<number> {
  const since = new Date(Date.now() - 86_400_000);
  const rows = await database
    .select({ createdAt: matchRequests.createdAt })
    .from(matchRequests)
    .where(and(eq(matchRequests.userId, userId), gt(matchRequests.createdAt, since)))
    .orderBy(desc(matchRequests.createdAt))
    .limit(MATCH_DAILY_LIMIT);
  if (rows.length < MATCH_DAILY_LIMIT) return 0;
  const oldest = rows[rows.length - 1].createdAt.getTime();
  return Math.max(1, Math.ceil((oldest + 86_400_000 - Date.now()) / 1000));
}

export const recordMatchRequest = (userId: string, database: typeof db = db) =>
  database.insert(matchRequests).values({ userId });
