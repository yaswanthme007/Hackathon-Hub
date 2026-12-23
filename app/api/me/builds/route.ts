import { NextResponse } from 'next/server';
import { requireUserIdOrToken } from '@/lib/auth/require';
import { listBuilds } from '@/lib/builds/queries';
import { unauthorized } from '@/lib/http/json';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = await requireUserIdOrToken(req);
  return userId ? NextResponse.json({ items: await listBuilds(userId) }) : unauthorized();
}
