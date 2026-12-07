import { NextResponse } from 'next/server';
import { readHealth } from '@/lib/jobs/heartbeat';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const health = await readHealth();
    return NextResponse.json(health, { status: health.ok ? 200 : 503, headers });
  } catch {
    return NextResponse.json({ ok: false, checks: { db: { ok: false, lastOkAt: null, reason: 'db_unreachable' } } }, { status: 503, headers });
  }
}
