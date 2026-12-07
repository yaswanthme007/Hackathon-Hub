import { NextResponse } from 'next/server';

// Local helpers; controller dedupes with lib/http/json.ts at merge.
export const badRequest = (msg: string) => NextResponse.json({ error: msg }, { status: 400 });
export const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
export const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 });

export async function readJson(req: Request): Promise<unknown | undefined> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}
