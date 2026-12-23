import { auth } from './index';
import { bearerToken, verifyToken } from './tokens';

/** Returns the signed-in owner's user id, or null if unauthenticated. */
export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

/** Session OR `Authorization: Bearer hh_…` (nofi). Read routes and the build report opt in. */
export async function requireUserIdOrToken(req: Request): Promise<string | null> {
  const token = bearerToken(req);
  if (token) return verifyToken(token);
  return requireUserId();
}
