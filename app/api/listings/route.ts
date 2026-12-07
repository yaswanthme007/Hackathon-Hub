import { NextRequest, NextResponse } from 'next/server';
import { badRequest } from '@/lib/http/json';
import { requireUserId } from '@/lib/auth/require';
import { listListings, listListingsQuerySchema } from '@/lib/listings/query';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const parsed = listListingsQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => i.message).join('; '));
  const userId = await requireUserId();
  const { items, total, page, limit } = await listListings(parsed.data, userId);
  return NextResponse.json({ listings: items, total, page, limit });
}
