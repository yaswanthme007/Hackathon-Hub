import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, notFound, readJson, unauthorized } from '@/lib/http/json';
import { deleteMilestone, patchMilestone, type MutResult } from '@/lib/milestones/queries';
import { milestonePatchSchema } from '@/lib/milestones/schemas';

export const dynamic = 'force-dynamic';

const respond = (r: MutResult) =>
  r === 'ok'
    ? NextResponse.json({ ok: true })
    : r === 'read_only'
      ? badRequest('shared milestones are read-only')
      : notFound();

export async function PATCH(req: Request, { params }: { params: Promise<{ mid: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { mid } = await params;
  const parsed = milestonePatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  return respond(await patchMilestone(userId, mid, parsed.data));
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ mid: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { mid } = await params;
  return respond(await deleteMilestone(userId, mid));
}
