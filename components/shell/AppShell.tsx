import type { ReactNode } from 'react';
import { MobileHeader, MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

/**
 * App frame used by the root layout: sidebar (md+) or header + bottom tabs (mobile).
 * `unreadCount` feeds the Inbox badge (wired to notifications in a later task).
 */
export function AppShell({ children, unreadCount = 0 }: { children: ReactNode; unreadCount?: number }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Sidebar unreadCount={unreadCount} />
      <MobileHeader />
      <div className="md:pl-rail lg:pl-sidebar">
        <main id="main" tabIndex={-1} className="min-h-dvh pb-[calc(var(--hh-mobile-nav-h)+env(safe-area-inset-bottom))] outline-none md:pb-0">
          {children}
        </main>
      </div>
      <MobileNav unreadCount={unreadCount} />
    </>
  );
}
