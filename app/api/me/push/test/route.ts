import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { requireUserId } from '@/lib/auth/require';
import { db } from '@/lib/db';
import { pushSubscriptions } from '@/lib/db/schema';
import { unauthorized } from '@/lib/http/json';
import { getSenders } from '@/lib/notify/senders-registry';

export async function POST() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const results = await Promise.all(
    subs.map((s) => getSenders().push(s, { id: 'test', type: 'reminder', title: 'Notifications work', body: 'You will hear about deadlines, date changes and your builds here.', url: '/today', dedupeKey: `test:${Date.now()}` })),
  );
  return NextResponse.json({ devices: subs.length, sent: results.filter((r) => r === 'ok').length });
}
