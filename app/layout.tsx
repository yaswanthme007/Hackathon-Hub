import type { Metadata, Viewport } from 'next';
import { Overpass } from 'next/font/google';
import Link from 'next/link';
import { BottomNav, HeaderExtras, TopNav } from '@/components/shell/Nav';
import { requireUserId } from '@/lib/auth/require';
import { countUnread } from '@/lib/notify/prefs';
import './globals.css';

const overpass = Overpass({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--font-overpass' });

export const metadata: Metadata = {
  title: { default: 'HackathonHub', template: '%s | HackathonHub' },
  description: 'Hackathons and tech events worth applying to, with their dates.',
  applicationName: 'HackathonHub',
  appleWebApp: { capable: true, title: 'HackHub', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#131d31' }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUserId();
  const unread = userId ? await countUnread(userId).catch(() => 0) : 0;
  return (
    <html lang="en" className={overpass.variable}>
      <body className="min-h-dvh font-sans antialiased">
        <a href="#main" className="sr-only z-50 rounded-md bg-sign px-4 py-2 font-semibold text-sign-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-2 sm:px-6">
            <Link href="/" className="flex min-h-11 items-center gap-2.5 text-lg font-extrabold tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="" width={30} height={30} />
              <span className="pt-0.5">HackathonHub</span>
            </Link>
            {userId && <><div className="ml-auto"><TopNav unread={unread} /></div><HeaderExtras /></>}
          </div>
        </header>
        <main id="main" tabIndex={-1} className="pb-24 outline-none lg:pb-10">{children}</main>
        {userId && <BottomNav unread={unread} />}
      </body>
    </html>
  );
}
