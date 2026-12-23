import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { unauthorized } from '@/lib/http/json';
import { runScrape } from '@/lib/jobs/scrape';
import { getSourceStatus } from '@/lib/jobs/status';

export const maxDuration = 300;
const COOLDOWN_MS = 10 * 60_000;

/** "Check all sites now" in Settings. Spaced out so the sites are not hammered. */
export async function POST() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const last = (await getSourceStatus()).jobs.scrape?.lastRunAt;
  if (last && Date.now() - last.getTime() < COOLDOWN_MS) return NextResponse.json({ error: 'The sites were checked less than 10 minutes ago. Try again later.' }, { status: 429 });
  const { ok, results } = await runScrape();
  return NextResponse.json({ ok, found: Object.values(results).reduce((n, r) => n + r.count, 0), failed: Object.values(results).filter((r) => !r.ok).length });
}
