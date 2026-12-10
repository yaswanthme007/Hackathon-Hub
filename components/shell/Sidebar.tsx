'use client';

import { motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';
import { Logo } from './Logo';
import { NAV_ITEMS, formatUnread, isActive } from './nav';
import { UserMenu } from './UserMenu';

/**
 * Desktop navigation. md: icon rail (labels via aria-label/title); lg+: full sidebar.
 * Hidden below md, where MobileNav takes over.
 */
export function Sidebar({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname();
  const { status } = useSession();
  const signedOut = status === 'unauthenticated';

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-rail flex-col border-r border-border bg-surface md:flex lg:w-sidebar">
      <div className="flex h-16 items-center justify-center px-4 lg:justify-start">
        <Logo className="lg:hidden" compact />
        <Logo className="hidden lg:flex" />
      </div>

      <nav aria-label="Primary" className="flex-1 px-3 py-2">
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href, pathname);
            const locked = signedOut && item.requiresAuth;
            const showUnread = item.unread && unreadCount > 0;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  title={item.label}
                  className={cn(
                    'group relative flex h-10 items-center justify-center gap-3 rounded-control px-3 text-sm font-medium transition-colors duration-150 lg:justify-start',
                    active ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active"
                      className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent-text"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative">
                    <Icon className={cn('size-[18px]', active && 'text-accent-text')} aria-hidden="true" />
                    {showUnread && (
                      <span className="absolute -right-1 -top-1 size-2 rounded-full bg-accent-text ring-2 ring-surface lg:hidden" aria-hidden="true" />
                    )}
                  </span>
                  <span className="sr-only lg:not-sr-only lg:flex-1">{item.label}</span>
                  {showUnread && (
                    <span className="tabular hidden h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-fg lg:inline-flex">
                      {formatUnread(unreadCount)}
                    </span>
                  )}
                  {showUnread && <span className="sr-only">, {unreadCount} unread</span>}
                  {locked && (
                    <>
                      <Lock className="hidden size-3.5 text-fg-subtle lg:block" aria-hidden="true" />
                      <span className="sr-only">, sign-in required</span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-border p-3">
        <div className="hidden lg:block">
          <UserMenu placement="top" />
        </div>
        <div className="flex justify-center lg:hidden">
          <UserMenu placement="top" compact />
        </div>
      </div>
    </aside>
  );
}
