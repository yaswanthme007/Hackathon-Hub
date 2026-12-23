import { and, isNotNull, lt, ne, notExists, eq, sql } from 'drizzle-orm';
import { db as defaultDb } from '@/lib/db';
import { listings, scrapeRuns, userListings } from '@/lib/db/schema';
import { SOURCE_NAMES, type ListingInput, type Source } from '@/lib/listings/types';
import { SCRAPERS } from '@/lib/scrapers';
import { beat, type Db } from './heartbeat';
import { upsertListings } from './upsert';
import { refreshValues } from '@/lib/value/refresh';
import { computeMatchesForPending } from '@/lib/vault/match';

const SOURCE_TIMEOUT_MS = 90_000;
const RETENTION_DAYS = 60;
const SCRAPE_BUDGET_MS = 300_000; // route maxDuration

type Scraper = () => Promise<ListingInput[]>;
type SourceResult = { ok: boolean; count: number; error?: string };

function errMsg(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 500);
}

async function runSource(name: Source, scraper: Scraper): Promise<SourceResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${name}: timed out after ${SOURCE_TIMEOUT_MS / 1000}s`)), SOURCE_TIMEOUT_MS);
    });
    const rows = await Promise.race([scraper(), timeout]);
    if (rows.length === 0) return { ok: false, count: 0, error: `${name}: 0 rows` };
    await upsertListings(rows);
    return { ok: true, count: rows.length };
  } catch (e) {
    return { ok: false, count: 0, error: errMsg(e) };
  } finally {
    clearTimeout(timer);
  }
}

const FALLBACK_SOURCES: Source[] = [...SOURCE_NAMES];

export function defaultSources(env: Record<string, string | undefined> = process.env): Source[] {
  const raw = env.SCRAPE_SOURCES;
  if (!raw || !raw.trim()) return FALLBACK_SOURCES;
  const valid = Object.keys(SCRAPERS) as Source[];
  const picked = raw
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter((x): x is Source => (valid as string[]).includes(x));
  return picked.length ? [...new Set(picked)] : FALLBACK_SOURCES;
}

export async function runScrape(
  opts: { sources?: Source[]; scrapers?: Partial<Record<Source, Scraper>>; db?: Db } = {},
): Promise<{ ok: boolean; results: Record<string, SourceResult>; durationMs: number }> {
  const database = opts.db ?? defaultDb;
  const started = Date.now();
  const scrapers = { ...SCRAPERS, ...(opts.scrapers ?? {}) } as Record<Source, Scraper>;
  const sources = opts.sources ?? defaultSources();
  if (sources.length === 0) {
    const durationMs = Date.now() - started;
    await beat('scrape', { ok: false, error: 'no sources', durationMs }, database);
    return { ok: false, results: {}, durationMs };
  }

  const settled = await Promise.allSettled(
    sources.map(async (s) => {
      const startedAt = new Date();
      const r = await runSource(s, scrapers[s]);
      return { s, startedAt, r };
    }),
  );

  const results: Record<string, SourceResult> = {};
  const runRows: (typeof scrapeRuns.$inferInsert)[] = [];
  settled.forEach((o, i) => {
    const s = sources[i];
    const startedAt = o.status === 'fulfilled' ? o.value.startedAt : new Date(started);
    const r: SourceResult = o.status === 'fulfilled' ? o.value.r : { ok: false, count: 0, error: errMsg(o.reason) };
    results[s] = r;
    runRows.push({ job: 'scrape', source: s, startedAt, finishedAt: new Date(), ok: r.ok, count: r.count, error: r.error ?? null });
  });

  let logError: string | undefined;
  try {
    if (runRows.length) await database.insert(scrapeRuns).values(runRows);
  } catch (e) {
    logError = `scrape_runs insert failed: ${errMsg(e)}`;
  }

  // value scores and cross-site duplicates; the board reads these
  let valueError: string | undefined;
  try {
    await refreshValues(database);
  } catch (e) {
    valueError = `value refresh failed: ${errMsg(e)}`;
  }

  // similar-winner matches for new/changed listings; best-effort, never fails the scrape
  try {
    const budget = Math.max(0, Math.min(60_000, SCRAPE_BUDGET_MS - (Date.now() - started) - 30_000));
    await computeMatchesForPending(50, database, { deadlineMs: budget });
  } catch (e) {
    console.error('computeMatchesForPending failed:', errMsg(e));
  }

  // cleanup: old, non-manual, unreferenced listings
  let cleanupError: string | undefined;
  try {
    await database.delete(listings).where(
      and(
        ne(listings.source, 'manual'),
        isNotNull(listings.endsAt),
        lt(listings.endsAt, sql`now() - interval '${sql.raw(String(RETENTION_DAYS))} days'`),
        notExists(database.select({ one: sql`1` }).from(userListings).where(eq(userListings.listingId, listings.id))),
      ),
    );
  } catch (e) {
    cleanupError = `cleanup failed: ${errMsg(e)}`;
  }

  const failed = Object.entries(results).filter(([, r]) => !r.ok);
  // One blocked site must not turn the daily run red for good; half or more failing does.
  // Every failure is still logged per source in scrape_runs and shown in Settings.
  const ok = failed.length * 2 < sources.length && !logError && !cleanupError && !valueError;
  const errors = [
    ...failed.map(([s, r]) => `${s}: ${r.error}`),
    ...(logError ? [logError] : []),
    ...(cleanupError ? [cleanupError] : []),
    ...(valueError ? [valueError] : []),
  ];
  const durationMs = Date.now() - started;
  await beat('scrape', { ok, error: errors.length ? errors.join('; ') : undefined, durationMs }, database);
  return { ok, results, durationMs };
}
