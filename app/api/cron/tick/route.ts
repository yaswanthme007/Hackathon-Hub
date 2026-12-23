import { NextResponse } from 'next/server';
import { isCronAuthorized } from '@/lib/http/cronAuth';
import { unauthorized } from '@/lib/http/json';
import { runTick } from '@/lib/notify/tick';
import { getSenders } from '@/lib/notify/senders-registry';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

async function handle(req: Request) {
  if (!isCronAuthorized(req)) return unauthorized();
  try {
    return NextResponse.json(await runTick({ senders: getSenders() }), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ ok: false, error: 'tick_failed' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export const GET = handle;
export const POST = handle;
