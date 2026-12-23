import { NextResponse } from 'next/server';
import { notFound } from '@/lib/http/json';
import { requireUserId } from '@/lib/auth/require';
import { getListingWinners } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

/** Stored "similar past winners" for a listing; a listing with no matches returns []. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const userId = await requireUserId();
  const cards = await getListingWinners(userId, id);
  return cards ? NextResponse.json(cards) : notFound();
}
