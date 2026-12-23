'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';
import { isActive, NAV } from './nav-items';

const Unread = ({ n }: { n: number }) => (
  <span className="grid min-w-5 place-items-center rounded-full bg-stop px-1 pt-px text-xs font-bold leading-5 text-surface">
    {n > 9 ? '9+' : n}
    <span className="sr-only"> unread</span>
  </span>
);

export function TopNav({ unread }: { unread: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden gap-1 lg:flex">
      {NAV.map(({ href, label, icon: Icon }) => {
        const on = isActive(href, path);
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined}
            className={cn('flex min-h-10 items-center gap-2 rounded-md px-3 pt-0.5 font-semibold', on ? 'bg-sign text-sign-ink' : 'text-muted hover:text-ink')}>
            <Icon className="-mt-0.5 size-4.5" aria-hidden="true" />
            {label}
            {href === '/inbox' && unread > 0 && <Unread n={unread} />}
          </Link>
        );
      })}
    </nav>
  );
}

/** Phone: five tabs at the thumb. Winners and Settings sit in the header. */
export function BottomNav({ unread }: { unread: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      {NAV.filter((n) => n.phone).map(({ href, label, icon: Icon }) => {
        const on = isActive(href, path);
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cn('flex flex-1 flex-col items-center gap-0.5 py-1.5 text-xs font-semibold', on ? 'text-ink' : 'text-muted')}>
            <span className={cn('relative grid h-7 w-12 place-items-center rounded-md', on && 'bg-sign text-sign-ink')}>
              <Icon className="size-5" aria-hidden="true" />
              {href === '/inbox' && unread > 0 && <span className="absolute -right-1 -top-1"><Unread n={unread} /></span>}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function HeaderExtras() {
  const path = usePathname();
  return (
    <div className="ml-auto flex lg:hidden">
      {NAV.filter((n) => !n.phone).map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-label={label} aria-current={isActive(href, path) ? 'page' : undefined} className={cn('grid size-11 place-items-center rounded-md', isActive(href, path) ? 'bg-sign text-sign-ink' : 'text-muted')}>
          <Icon className="size-5" aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}
