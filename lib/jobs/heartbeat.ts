import { inArray } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { db as defaultDb } from '@/lib/db';
import * as schema from '@/lib/db/schema';

export type Db = NeonHttpDatabase<typeof schema>;
export type JobName = 'scrape' | 'tick' | 'review';
type Check = { ok: boolean; lastOkAt: string | null; reason?: string };
type Row = typeof schema.heartbeats.$inferSelect;

const STALE_MS: Record<JobName, number> = {
  scrape: 26 * 60 * 60 * 1000,
  tick: 2 * 60 * 60 * 1000,
  review: 26 * 60 * 60 * 1000,
};

export async function beat(
  name: JobName,
  r: { ok: boolean; error?: string; durationMs: number },
  database: Db = defaultDb,
  now: Date = new Date(),
): Promise<void> {
  const set = {
    lastRunAt: now,
    lastError: r.ok ? null : (r.error ?? 'failed').slice(0, 500),
    durationMs: Math.round(r.durationMs),
    ...(r.ok ? { lastOkAt: now } : {}),
  };
  await database
    .insert(schema.heartbeats)
    .values({ name, ...set })
    .onConflictDoUpdate({ target: schema.heartbeats.name, set });
}

function check(row: Row | undefined, staleMs: number, now: Date): Check {
  if (!row) return { ok: false, lastOkAt: null, reason: 'never_ran' };
  const lastOkAt = row.lastOkAt ? row.lastOkAt.toISOString() : null;
  if (row.lastError) return { ok: false, lastOkAt, reason: 'last_run_failed' };
  if (!row.lastOkAt || now.getTime() - row.lastOkAt.getTime() > staleMs) return { ok: false, lastOkAt, reason: 'stale' };
  return { ok: true, lastOkAt };
}

/**
 * scrape: always checked (never ran = unhealthy). tick: checked only once a tick heartbeat
 * row exists (never ran → omitted, not red); stale after 2 h or if the last run failed.
 */
export async function readHealth(
  now: Date = new Date(),
  database: Db = defaultDb,
): Promise<{ ok: boolean; checks: Record<string, Check> }> {
  const rows: Row[] = await database
    .select()
    .from(schema.heartbeats)
    .where(inArray(schema.heartbeats.name, ['scrape', 'tick', 'review']));
  const by = new Map(rows.map((r) => [r.name, r]));
  const checks: Record<string, Check> = { scrape: check(by.get('scrape'), STALE_MS.scrape, now) };
  const tick = by.get('tick');
  if (tick) checks.tick = check(tick, STALE_MS.tick, now);
  const review = by.get('review');
  if (review) checks.review = check(review, STALE_MS.review, now);
  return { ok: Object.values(checks).every((c) => c.ok), checks };
}
