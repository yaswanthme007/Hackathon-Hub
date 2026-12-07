import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, readJson, unauthorized } from '@/lib/pipeline/http';
import { createManualListing } from '@/lib/pipeline/queries';
import { manualListingInputSchema } from '@/lib/pipeline/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = manualListingInputSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest('Invalid body');
  const out = await createManualListing(userId, parsed.data);
  return NextResponse.json(out, { status: out.linkedExisting ? 200 : 201 });
}
