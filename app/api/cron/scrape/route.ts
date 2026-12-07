import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isCronAuthorized } from '@/lib/http/cronAuth';
import { badRequest, unauthorized } from '@/lib/http/json';
import { runScrape } from '@/lib/jobs/scrape';
import type { Source } from '@/lib/listings/types';

export const maxDuration = 300;

const SOURCES = ['unstop', 'devfolio', 'devpost', 'hackerearth'] as const satisfies readonly Source[];
const bodySchema = z.object({ sources: z.array(z.enum(SOURCES)).optional() }).strict();

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return unauthorized();
  return NextResponse.json(await runScrape());
}

export async function POST(req: Request) {
  if (!isCronAuthorized(req)) return unauthorized();
  let raw: unknown = {};
  const text = await req.text();
  if (text.trim()) {
    try {
      raw = JSON.parse(text);
    } catch {
      return badRequest('Invalid JSON');
    }
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return badRequest('Invalid body: sources must be an array of known sources');
  const sources = parsed.data.sources?.length ? parsed.data.sources : undefined;
  return NextResponse.json(await runScrape({ sources }));
}
