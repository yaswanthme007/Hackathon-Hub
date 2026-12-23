import { NextRequest, NextResponse } from 'next/server';
import { badRequest } from '@/lib/http/json';
import { browseProjects, projectsQuerySchema } from '@/lib/vault/queries';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const parsed = projectsQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => i.message).join('; '));
  return NextResponse.json(await browseProjects(parsed.data));
}
