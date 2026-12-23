import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/require';
import { badRequest, readJson, unauthorized } from '@/lib/http/json';
import { getPrefs, prefsSchema, savePrefs } from '@/lib/notify/prefs';

export const dynamic = 'force-dynamic';

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  return NextResponse.json({
    prefs: await getPrefs(userId),
    channels: {
      push: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT),
      email: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
      ai: !!process.env.GROQ_API_KEY,
    },
    vapidKey: process.env.VAPID_PUBLIC_KEY ?? null,
  });
}

export async function PUT(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = prefsSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues.map((i) => i.message).join('; '));
  return NextResponse.json({ prefs: await savePrefs(userId, parsed.data) });
}
