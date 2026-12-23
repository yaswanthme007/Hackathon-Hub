import { NextResponse } from 'next/server';
import { badRequest, readJson, unauthorized } from '@/lib/http/json';
import { requireUserId } from '@/lib/auth/require';
import { matchText } from '@/lib/vault/match';
import { matchBodySchema, matchCards, matchRetryAfter, recordMatchRequest } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = matchBodySchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => i.message).join('; '));
  const wait = await matchRetryAfter(userId);
  if (wait > 0) {
    return NextResponse.json({ error: 'Daily match limit reached' }, { status: 429, headers: { 'Retry-After': String(wait) } });
  }
  const items = matchCards(await matchText(parsed.data.text, parsed.data.tags ?? []));
  await recordMatchRequest(userId); // only counted once the match succeeded
  return NextResponse.json({ items });
}
