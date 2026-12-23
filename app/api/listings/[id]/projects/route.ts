import { NextRequest, NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, notFound } from '@/lib/http/json';
import { getListingProjects, listingProjectsSchema } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

/** Past projects for one hackathon's page; `q` searches all of them with this organiser's first. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const parsed = listingProjectsSchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => i.message).join('; '));
  const found = await getListingProjects(await requireUserId(), (await ctx.params).id, parsed.data);
  return found ? NextResponse.json(found) : notFound();
}
