import { eq } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { db as defaultDb } from '@/lib/db';
import * as schema from '@/lib/db/schema';

export type Db = NeonHttpDatabase<typeof schema>;

const STALE_MS = 26 * 60 * 60 * 1000;

export async function beat(
  name: 'scrape',
  r: { ok: boolean; error?: string; durationMs: number },
  database: Db = defaultDb,
): Promise<void> {
  const now = new Date();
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

export async function readHealth(
  now: Date = new Date(),
  database: Db = defaultDb,
): Promise<{ ok: boolean; checks: Record<string, { ok: boolean; lastOkAt: string | null; reason?: string }> }> {
  const rows = await database.select().from(schema.heartbeats).where(eq(schema.heartbeats.name, 'scrape'));
  const row = rows[0];
  let check: { ok: boolean; lastOkAt: string | null; reason?: string };
  if (!row) {
    check = { ok: false, lastOkAt: null, reason: 'never run' };
  } else {
    const lastOkAt = row.lastOkAt ? row.lastOkAt.toISOString() : null;
    if (row.lastError) check = { ok: false, lastOkAt, reason: `last run errored: ${row.lastError}` };
    else if (!row.lastOkAt || now.getTime() - row.lastOkAt.getTime() > STALE_MS)
      check = { ok: false, lastOkAt, reason: 'stale (no successful run in 26h)' };
    else check = { ok: true, lastOkAt };
  }
  return { ok: check.ok, checks: { scrape: check } };
}
