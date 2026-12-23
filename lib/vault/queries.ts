import { and, asc, desc, eq, getTableColumns, gt, isNull, ne, or, sql, count, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { listings, matchRequests, milestones, pastProjects, psMatches, userListings } from '@/lib/db/schema';
import { isUuid } from '@/lib/pipeline/schemas';
import { listMilestones } from '@/lib/milestones/queries';
import type { Match, PastProjectRow } from '@/lib/vault/match';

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
  tags: string[];
  team: string[];
  links: { project: string | null; github: string | null; demo: string | null; video: string | null };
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
    tags: p.tags,
    team: p.team,
    links: { project: p.sourceUrl, github: p.github, demo: p.demo, video: p.video },
    score,
  };
}

export const matchCards = (ms: Match[]) => ms.map((m) => toCard(m.project, Math.round(m.score * 1000) / 1000));

const visibleTo = (userId: string | null): SQL =>
  userId ? or(ne(listings.source, 'manual'), eq(listings.createdBy, userId))! : ne(listings.source, 'manual');

// explicit columns: no search / contentHash / matchedHash / createdBy
const publicListingCols = {
  id: listings.id,
  kind: listings.kind,
  source: listings.source,
  url: listings.url,
  title: listings.title,
  description: listings.description,
  imageUrl: listings.imageUrl,
  organizer: listings.organizer,
  prizeText: listings.prizeText,
  prizeUsd: listings.prizeUsd,
  tags: listings.tags,
  domains: listings.domains,
  mode: listings.mode,
  location: listings.location,
  city: listings.city,
  country: listings.country,
  timezone: listings.timezone,
  participants: listings.participants,
  registrationDeadline: listings.registrationDeadline,
  startsAt: listings.startsAt,
  endsAt: listings.endsAt,
  winnersAnnounced: listings.winnersAnnounced,
  firstSeenAt: listings.firstSeenAt,
  lastSeenAt: listings.lastSeenAt,
  updatedAt: listings.updatedAt,
};

export async function getListingDetail(userId: string | null, id: string) {
  if (!isUuid(id)) return null;
  const [listing] = await db.select(publicListingCols).from(listings).where(and(eq(listings.id, id), visibleTo(userId))).limit(1);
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
  let tracked: { stage: string } | null = null;
  if (userId) {
    const [t] = await db.select({ stage: userListings.stage }).from(userListings)
      .where(and(eq(userListings.userId, userId), eq(userListings.listingId, id))).limit(1);
    tracked = t ?? null;
  }
  return { listing, milestones: ms ?? [], tracked };
}

/** Stored matches only (never computed on request). null = listing not visible. */
export async function getListingWinners(userId: string | null, id: string): Promise<WinnerCard[] | null> {
  if (!isUuid(id)) return null;
  const [l] = await db.select({ id: listings.id }).from(listings).where(and(eq(listings.id, id), visibleTo(userId))).limit(1);
  if (!l) return null;
  const { search: _s, ...cols } = getTableColumns(pastProjects);
  const rows = await db
    .select({ p: cols, score: psMatches.score })
    .from(psMatches)
    .innerJoin(pastProjects, eq(pastProjects.id, psMatches.pastProjectId))
    .where(eq(psMatches.listingId, id))
    .orderBy(desc(psMatches.score), asc(psMatches.rank));
  return rows.map((r) => toCard(r.p as PastProjectRow, Math.round(r.score * 1000) / 1000));
}

const emptyToUndef = (v: unknown) => (v === '' ? undefined : v);
export const projectsQuerySchema = z.object({
  q: z.preprocess(emptyToUndef, z.string().trim().max(200).optional()),
  tag: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  domain: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  company: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  year: z.preprocess(emptyToUndef, z.coerce.number().int().min(1990).max(2100).optional()),
  place: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).max(100).optional()),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(24),
});
export type ProjectsQuery = z.infer<typeof projectsQuerySchema>;

export async function browseProjects(q: ProjectsQuery) {
  const { search: _s, ...cols } = getTableColumns(pastProjects);
  const conds: SQL[] = [];
  const tsq = q.q ? sql`websearch_to_tsquery('english', ${q.q})` : null;
  if (tsq) conds.push(sql`${pastProjects.search} @@ ${tsq}`);
  if (q.tag) conds.push(sql`lower(${q.tag}) = ANY(array(select lower(x) from unnest(${pastProjects.tags}) x))`);
  if (q.domain) conds.push(sql`lower(${pastProjects.domain}) = lower(${q.domain})`);
  if (q.company) conds.push(sql`lower(${pastProjects.company}) = lower(${q.company})`);
  if (q.year) conds.push(eq(pastProjects.year, q.year));
  if (q.place) conds.push(eq(pastProjects.place, q.place));
  const where = conds.length ? and(...conds) : undefined;
  const order = tsq
    ? [sql`ts_rank_cd(${pastProjects.search}, ${tsq}) desc`, asc(pastProjects.uid)]
    : [desc(sql`coalesce(${pastProjects.year}, 0)`), sql`${pastProjects.place} asc nulls last`, asc(pastProjects.uid)];
  const [rows, [tot]] = await Promise.all([
    db.select(cols).from(pastProjects).where(where).orderBy(...order).limit(q.limit).offset((q.page - 1) * q.limit),
    db.select({ n: count() }).from(pastProjects).where(where),
  ]);
  return { items: rows.map((r) => toCard(r as PastProjectRow, null)), total: Number(tot?.n ?? 0), page: q.page, limit: q.limit };
}

export async function getProject(uid: string): Promise<WinnerCard | null> {
  const { search: _s, ...cols } = getTableColumns(pastProjects);
  const [r] = await db.select(cols).from(pastProjects).where(eq(pastProjects.uid, uid)).limit(1);
  return r ? toCard(r as PastProjectRow, null) : null;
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
