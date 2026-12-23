import { NextResponse } from 'next/server';
import { notFound, unauthorized } from '@/lib/http/json';
import { requireUserId } from '@/lib/auth/require';
import { getProject, getStory } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

/** A project with its write-up. Signed-in only: the first read fetches from another site. */
export async function GET(_req: Request, ctx: { params: Promise<{ uid: string }> }) {
  if (!(await requireUserId())) return unauthorized();
  const { uid } = await ctx.params;
  const project = await getProject(uid);
  if (!project) return notFound();
  return NextResponse.json({ project, story: await getStory(uid) });
}
