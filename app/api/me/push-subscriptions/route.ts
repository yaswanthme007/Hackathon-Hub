import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, readJson, unauthorized } from '@/lib/http/json';
import { removeSubscription, saveSubscription, subscriptionSchema } from '@/lib/notify/prefs';

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = subscriptionSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid subscription');
  await saveSubscription(userId, parsed.data);
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = z.object({ endpoint: z.string().max(1000) }).safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  await removeSubscription(userId, parsed.data.endpoint);
  return NextResponse.json({ ok: true });
}
