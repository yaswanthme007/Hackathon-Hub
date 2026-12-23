/** Paths anyone may ask for. Everything else needs a signed-in, registered email. Each of these holds no private data or checks its own secret. */
const OPEN = [/^\/signin$/, /^\/api\/auth(\/|$)/, /^\/api\/health$/, /^\/api\/cron\/[a-z]+$/];
export const isOpenPath = (path: string) => OPEN.some((re) => re.test(path));

/** Where to go after signing in: one of our own pages, never another site. */
export function safeNext(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return '/';
  try {
    const u = new URL(raw, 'http://self.invalid');
    return u.origin === 'http://self.invalid' && !u.pathname.startsWith('//') && !/^\/(api|signin)(\/|$)/.test(u.pathname) ? u.pathname + u.search : '/';
  } catch {
    return '/';
  }
}
