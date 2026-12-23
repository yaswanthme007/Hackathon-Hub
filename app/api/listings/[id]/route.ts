import { NextResponse } from 'next/server';
import { notFound } from '@/lib/http/json';
import { requireUserId } from '@/lib/auth/require';
import { getListingDetail } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const userId = await requireUserId();
  const detail = await getListingDetail(userId, id);
  return detail ? NextResponse.json(detail) : notFound();
}
