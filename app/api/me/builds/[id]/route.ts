import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth/require';
import { deleteBuild, linkBuild } from '@/lib/builds/queries';
import { badRequest, notFound, readJson, unauthorized } from '@/lib/http/json';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = z.object({ listingId: z.uuid().nullable() }).strict().safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  return (await linkBuild(userId, (await params).id, parsed.data.listingId)) ? NextResponse.json({ ok: true }) : notFound();
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  return (await deleteBuild(userId, (await params).id)) ? NextResponse.json({ ok: true }) : notFound();
}
