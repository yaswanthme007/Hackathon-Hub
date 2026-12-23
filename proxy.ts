import { NextResponse, type NextRequest } from 'next/server';
import { isOpenPath } from '@/lib/auth/gate';
import { requireUserIdOrToken } from '@/lib/auth/require';

/** The whole app is private: no page and no data without a registered email (or a token its owner made). */
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isOpenPath(pathname)) return NextResponse.next();
  if (await requireUserIdOrToken(req)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const to = new URL('/signin', req.url);
  if (pathname !== '/') to.searchParams.set('next', pathname + search);
  return NextResponse.redirect(to);
}

// Left out: build files, and the icons, manifest and notification worker a phone loads without cookies.
export const config = {
  matcher: ['/((?!_next/static|_next/image|sw\\.js$|manifest\\.webmanifest$|icon\\.svg$|apple-icon\\.png$|icon-192\\.png$|icon-512\\.png$|icon-maskable-512\\.png$|badge-96\\.png$).*)'],
};
