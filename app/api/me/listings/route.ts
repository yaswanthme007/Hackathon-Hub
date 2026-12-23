import { NextResponse } from 'next/server';
import { requireUserId, requireUserIdOrToken } from '@/lib/auth/require';
import { badRequest, notFound, readJson, unauthorized } from '@/lib/http/json';
import { getPipeline, removeFromPipeline, setStage } from '@/lib/pipeline/queries';
import { removeBodySchema, setStageBodySchema } from '@/lib/pipeline/schemas';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = await requireUserIdOrToken(req);
  if (!userId) return unauthorized();
  return NextResponse.json(await getPipeline(userId));
}

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = setStageBodySchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  const r = await setStage(userId, parsed.data.listingId, parsed.data.stage);
  return r === 'ok' ? NextResponse.json({ ok: true }) : notFound();
}

export async function DELETE(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = removeBodySchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  const r = await removeFromPipeline(userId, parsed.data.listingId);
  return r === 'ok' ? NextResponse.json({ ok: true }) : notFound();
}
