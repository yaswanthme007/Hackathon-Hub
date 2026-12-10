'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { LogIn, LogOut, Settings } from 'lucide-react';
import { signIn, signOut, useSession } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/components/ui/cn';

function Avatar({ name, image, size = 32 }: { name: string; image?: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return image ? (
    // Plain <img>: tiny avatar, remote host already allow-listed; next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" width={size} height={size} referrerPolicy="no-referrer" className="shrink-0 rounded-full bg-surface-2" />
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-violet-300"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials || '?'}
    </span>
  );
}

export interface UserMenuProps {
  /** Which way the menu opens: up from the sidebar foot, down from the mobile header. */
  placement?: 'top' | 'bottom';
  /** Icon-only trigger (sidebar rail, mobile header). */
  compact?: boolean;
}

export function UserMenu({ placement = 'top', compact = false }: UserMenuProps) {
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (status === 'loading') {
    return (
      <div className={cn('flex items-center gap-2.5', !compact && 'px-2 py-1.5')} aria-hidden="true">
        <Skeleton className="size-8 rounded-full" />
        {!compact && <Skeleton className="h-3 w-24" />}
      </div>
    );
  }

  if (!session?.user) {
    return compact ? (
      <Button variant="secondary" size="icon" aria-label="Sign in with Google" onClick={() => signIn('google')}>
        <LogIn />
      </Button>
    ) : (
      <Button variant="secondary" className="w-full" leftIcon={<LogIn />} onClick={() => signIn('google')}>
        Sign in
      </Button>
    );
  }

  const name = session.user.name ?? session.user.email ?? 'Account';

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={compact ? `Account menu for ${name}` : undefined}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex items-center gap-2.5 rounded-control text-left transition-colors duration-150 hover:bg-surface-2',
          compact ? 'p-1' : 'w-full px-2 py-1.5',
          open && 'bg-surface-2',
        )}
      >
        <Avatar name={name} image={session.user.image} />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-fg">{name}</span>
            {session.user.email && <span className="block truncate text-xs text-fg-subtle">{session.user.email}</span>}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            aria-label="Account"
            initial={{ opacity: 0, y: placement === 'top' ? 4 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className={cn(
              'absolute z-50 w-56 rounded-card border border-border bg-elevated p-1 shadow-xl shadow-black/40',
              placement === 'top' ? 'bottom-full left-0 mb-2' : 'right-0 top-full mt-2',
            )}
          >
            <div className="px-2.5 py-2">
              <p className="truncate text-[13px] font-medium text-fg">{name}</p>
              {session.user.email && <p className="truncate text-xs text-fg-subtle">{session.user.email}</p>}
            </div>
            <div className="my-1 h-px bg-border" role="separator" />
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex h-9 items-center gap-2.5 rounded-control px-2.5 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              <Settings className="size-4" aria-hidden="true" /> Settings
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => signOut({ callbackUrl: '/' })}
              className="flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
