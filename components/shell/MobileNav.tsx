'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';
import { Logo } from './Logo';
import { NAV_ITEMS, formatUnread, isActive } from './nav';
import { UserMenu } from './UserMenu';

/** Top bar on small screens: brand + account. */
export function MobileHeader() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-canvas px-4 md:hidden">
      <Logo />
      <UserMenu placement="bottom" compact />
    </header>
  );
}

/** Bottom tab bar replacing the sidebar below md. */
export function MobileNav({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid h-mobile-nav grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href, pathname);
          const showUnread = item.unread && unreadCount > 0;
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-offset-[-2px]',
                  active ? 'text-fg' : 'text-fg-muted hover:text-fg',
                )}
              >
                <span className="relative">
                  <Icon className={cn('size-5', active && 'text-accent-text')} aria-hidden="true" />
                  {showUnread && (
                    <span className="tabular absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-fg">
                      {formatUnread(unreadCount)}
                    </span>
                  )}
                </span>
                {item.label}
                {showUnread && <span className="sr-only">, {unreadCount} unread</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
