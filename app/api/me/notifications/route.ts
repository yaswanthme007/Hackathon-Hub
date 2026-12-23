import { NextResponse } from 'next/server';
import { requireUserId, requireUserIdOrToken } from '@/lib/auth/require';
import { badRequest, readJson, unauthorized } from '@/lib/http/json';
import { getInbox, markRead, readSchema } from '@/lib/notify/prefs';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = await requireUserIdOrToken(req);
  return userId ? NextResponse.json(await getInbox(userId)) : unauthorized();
}

export async function PATCH(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = readSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  await markRead(userId, parsed.data);
  return NextResponse.json({ ok: true });
}
