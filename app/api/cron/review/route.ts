import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isCronAuthorized } from '@/lib/http/cronAuth';
import { unauthorized } from '@/lib/http/json';
import { beat } from '@/lib/jobs/heartbeat';
import { queueNewFinds } from '@/lib/notify/changes';
import { getSenders } from '@/lib/notify/senders-registry';
import { flushDue } from '@/lib/notify/tick';
import { refreshValues } from '@/lib/value/refresh';
import { reviewPending } from '@/lib/value/review';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/** Daily, after the scrape: AI check, rescore, then tell the owner what is new. */
async function handle(req: Request) {
  if (!isCronAuthorized(req)) return unauthorized();
  const started = Date.now();
  try {
    const review = await reviewPending();
    await refreshValues();
    const queued = await queueNewFinds(db);
    if (queued) await flushDue(db, getSenders());
    const ok = review.failed === 0 || review.reviewed > 0;
    await beat('review', { ok, error: ok ? undefined : `${review.failed} reviews failed`, durationMs: Date.now() - started });
    return NextResponse.json({ ok, ...review, queued });
  } catch (e) {
    await beat('review', { ok: false, error: e instanceof Error ? e.name : 'failed', durationMs: Date.now() - started }).catch(() => {});
    return NextResponse.json({ ok: false, error: 'review_failed' }, { status: 500 });
  }
}
export const GET = handle;
export const POST = handle;
