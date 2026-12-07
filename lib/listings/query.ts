import { z } from 'zod';
import { and, asc, desc, eq, gte, lte, or, isNull, isNotNull, ne, sql, type SQL } from 'drizzle-orm';
import { listings, type Listing } from '@/lib/db/schema';
import type { db as DefaultDb } from '@/lib/db';

export const LIMIT = 24 as const;

const emptyToUndef = (v: unknown) => (v === '' ? undefined : v);

export const listListingsQuerySchema = z.object({
  mode: z.enum(['all', 'online', 'offline', 'hybrid']).default('all'),
  search: z.preprocess(emptyToUndef, z.string().trim().max(200).optional()),
  tag: z.preprocess(emptyToUndef, z.string().max(100).optional()),
  domain: z.preprocess(emptyToUndef, z.string().max(100).optional()),
  sort: z.enum(['newest', 'deadline', 'participants', 'prize']).default('newest'),
  deadline: z.enum(['all', 'today', 'week', 'month']).default('all'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  kind: z.enum(['hackathon', 'event']).default('hackathon'),
});
export type ListListingsQuery = z.infer<typeof listListingsQuerySchema>;

const DAY = 86_400_000;
const DEADLINE_DAYS = { today: 3, week: 7, month: 30 } as const; // "today" = 3 days, as in the old route

const BS = String.fromCharCode(92);
const escapeLike = (s: string) =>
  s.split(BS).join(BS + BS).replace(/%/g, BS + '%').replace(/_/g, BS + '_');

export async function listListings(
  q: ListListingsQuery,
  userId: string | null,
  dbc?: typeof DefaultDb,
): Promise<{ items: Listing[]; total: number; page: number; limit: typeof LIMIT }> {
  const db = dbc ?? (await import('@/lib/db')).db;
  const now = new Date();
  const conds: SQL[] = [
    eq(listings.kind, q.kind),
    // hide ended; keep unknown end
    or(isNull(listings.endsAt), gte(listings.endsAt, now))!,
    // manual listings are private to their creator
    userId
      ? or(ne(listings.source, 'manual'), eq(listings.createdBy, userId))!
      : ne(listings.source, 'manual'),
  ];

  // "offline" (shown as In-Person) includes hybrid -- legacy behavior
  if (q.mode === 'offline') conds.push(or(eq(listings.mode, 'offline'), eq(listings.mode, 'hybrid'))!);
  else if (q.mode !== 'all') conds.push(eq(listings.mode, q.mode));

  if (q.search) {
    if (q.search.length <= 2) {
      conds.push(sql`${listings.title} ILIKE ${'%' + escapeLike(q.search) + '%'} ESCAPE '\\'`);
    } else {
      // websearch syntax never raises on arbitrary user text
      conds.push(sql`${listings.search} @@ websearch_to_tsquery('english', ${q.search})`);
    }
  }
  if (q.tag) conds.push(sql`${q.tag} = ANY(${listings.tags})`);
  if (q.domain) conds.push(sql`${q.domain} = ANY(${listings.domains})`);

  if (q.deadline !== 'all') {
    conds.push(
      isNotNull(listings.registrationDeadline),
      gte(listings.registrationDeadline, now),
      lte(listings.registrationDeadline, new Date(now.getTime() + DEADLINE_DAYS[q.deadline] * DAY)),
    );
  }

  const where = and(...conds);
  const order =
    q.sort === 'deadline'
      ? sql`${listings.registrationDeadline} ASC NULLS LAST`
      : q.sort === 'participants'
        ? sql`${listings.participants} DESC NULLS LAST`
        : q.sort === 'prize'
          ? sql`${listings.prizeUsd} DESC NULLS LAST`
          : desc(listings.firstSeenAt);

  const [items, [{ n }]] = await Promise.all([
    db.select().from(listings).where(where)
      .orderBy(order, asc(listings.id))
      .limit(LIMIT).offset((q.page - 1) * LIMIT),
    db.select({ n: sql<number>`count(*)::int` }).from(listings).where(where),
  ]);
  return { items, total: n, page: q.page, limit: LIMIT };
}
