import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { heartbeats, scrapeRuns } from '@/lib/db/schema';

/** The latest check of each site, plus when each daily job last ran. */
export async function getSourceStatus() {
  const [runs, beats] = await Promise.all([
    db.selectDistinctOn([scrapeRuns.source], { source: scrapeRuns.source, at: scrapeRuns.startedAt, ok: scrapeRuns.ok, count: scrapeRuns.count, error: scrapeRuns.error })
      .from(scrapeRuns).where(eq(scrapeRuns.job, 'scrape')).orderBy(scrapeRuns.source, desc(scrapeRuns.startedAt)),
    db.select().from(heartbeats),
  ]);
  return {
    sources: runs.flatMap((r) => (r.source ? [{ ...r, source: r.source }] : [])),
    jobs: Object.fromEntries(beats.map((b) => [b.name, { lastOkAt: b.lastOkAt, lastRunAt: b.lastRunAt, failed: !!b.lastError }])),
  };
}
