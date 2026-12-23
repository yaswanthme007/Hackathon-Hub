import { NextResponse } from 'next/server';
import { notFound } from '@/lib/http/json';
import { getProject } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ uid: string }> }) {
  const { uid } = await ctx.params;
  const card = await getProject(uid);
  return card ? NextResponse.json(card) : notFound();
}
