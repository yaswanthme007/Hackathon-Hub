import { auth } from './index';

/** Returns the signed-in owner's user id, or null if unauthenticated. */
export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
