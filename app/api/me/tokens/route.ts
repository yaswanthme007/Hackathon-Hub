import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth/require';
import { createToken, listTokens, revokeToken } from '@/lib/auth/tokens';
import { badRequest, notFound, readJson, unauthorized } from '@/lib/http/json';

export const dynamic = 'force-dynamic';

// Token management is session-only (a token cannot mint or revoke tokens).
const createSchema = z.object({ name: z.string().trim().min(1).max(60) });
const revokeSchema = z.object({ id: z.string().uuid() });

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  return NextResponse.json(await listTokens(userId));
}

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = createSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  return NextResponse.json(await createToken(userId, parsed.data.name), { status: 201 });
}

export async function DELETE(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = revokeSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  return (await revokeToken(userId, parsed.data.id)) ? NextResponse.json({ ok: true }) : notFound();
}
