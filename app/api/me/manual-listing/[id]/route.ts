import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, notFound, readJson, unauthorized } from '@/lib/pipeline/http';
import { deleteManualListing, updateManualListing } from '@/lib/pipeline/queries';
import { manualListingPatchSchema } from '@/lib/pipeline/schemas';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const parsed = manualListingPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  const r = await updateManualListing(userId, id, parsed.data);
  return r === 'ok' ? NextResponse.json({ ok: true }) : notFound();
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const r = await deleteManualListing(userId, id);
  return r === 'ok' ? NextResponse.json({ ok: true }) : notFound();
}
