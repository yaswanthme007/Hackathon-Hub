import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, notFound, readJson, unauthorized } from '@/lib/http/json';
import { createMilestone, listMilestones } from '@/lib/milestones/queries';
import { milestoneCreateSchema } from '@/lib/milestones/schemas';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const items = await listMilestones(userId, id);
  return items ? NextResponse.json({ items }) : notFound();
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const parsed = milestoneCreateSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  const r = await createMilestone(userId, id, parsed.data);
  return r ? NextResponse.json({ id: r.id }, { status: 201 }) : notFound();
}
