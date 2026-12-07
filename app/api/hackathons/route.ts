import { NextRequest, NextResponse } from 'next/server';
import { badRequest } from '@/lib/http/json';
import { requireUserId } from '@/lib/auth/require';
import { listListings, listListingsQuerySchema } from '@/lib/listings/query';
import { toLegacyHackathon } from '@/lib/listings/toLegacy';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const parsed = listListingsQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => i.message).join('; '));
  const userId = await requireUserId();
  const { items, total, page, limit } = await listListings(parsed.data, userId);
  return NextResponse.json({ hackathons: items.map(toLegacyHackathon), total, page, limit });
}
