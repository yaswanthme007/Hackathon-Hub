import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { isAllowedEmail } from './allowlist';
import { auth } from './index';
import { bearerToken, verifyToken } from './tokens';

/** The signed-in user's id, or null. The email list is read every time, so taking an email off it ends that session too. */
export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return isAllowedEmail(session?.user?.email) ? (session?.user?.id ?? null) : null;
}

/** Session OR `Authorization: Bearer hh_…` (nofi). Read routes and the build report opt in. */
export async function requireUserIdOrToken(req: Request): Promise<string | null> {
  const token = bearerToken(req);
  if (!token) return requireUserId();
  const id = await verifyToken(token);
  if (!id) return null;
  const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  return isAllowedEmail(owner?.email) ? id : null;
}
