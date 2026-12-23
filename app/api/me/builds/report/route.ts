import { NextResponse } from 'next/server';
import { requireUserIdOrToken } from '@/lib/auth/require';
import { saveReport } from '@/lib/builds/queries';
import { reportSchema } from '@/lib/builds/status';
import { db } from '@/lib/db';
import { badRequest, readJson, unauthorized } from '@/lib/http/json';
import { getSenders } from '@/lib/notify/senders-registry';
import { flushDue } from '@/lib/notify/tick';

/** Called by scripts/hub-report.mjs. The one write a token may do: it can only touch its owner's builds. */
export async function POST(req: Request) {
  const userId = await requireUserIdOrToken(req);
  if (!userId) return unauthorized();
  const parsed = reportSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  const r = await saveReport(userId, parsed.data);
  if (r.alerted) await flushDue(db, getSenders()).catch(() => {}); // the hourly tick retries
  return NextResponse.json(r);
}
