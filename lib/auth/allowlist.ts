/** Owner allowlist. Fails closed: missing/empty list or email => false. */
export function isAllowedEmail(
  email: string | null | undefined,
  list: string | undefined = process.env.ALLOWED_EMAILS,
): boolean {
  if (!email || !list) return false;
  const allowed = list
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return false;
  return allowed.includes(email.trim().toLowerCase());
}

/** Sign-in gate: Google must report a verified email AND it must be allowlisted. */
export function canSignIn(
  profile: { email_verified?: boolean | null } | null | undefined,
  email: string | null | undefined,
  list?: string,
): boolean {
  if (profile?.email_verified !== true) return false;
  return list === undefined ? isAllowedEmail(email) : isAllowedEmail(email, list);
}
