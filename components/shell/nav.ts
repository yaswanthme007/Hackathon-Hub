import { Bell, Compass, KanbanSquare, Settings, Trophy, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Signed-out users see a sign-in prompt on this route. */
  requiresAuth: boolean;
  /** Shows the unread badge. */
  unread?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Discover', icon: Compass, requiresAuth: false },
  { href: '/tracker', label: 'Tracker', icon: KanbanSquare, requiresAuth: true },
  { href: '/winners', label: 'Winners', icon: Trophy, requiresAuth: false },
  { href: '/inbox', label: 'Inbox', icon: Bell, requiresAuth: true, unread: true },
  { href: '/settings', label: 'Settings', icon: Settings, requiresAuth: true },
];

export function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** "9+" style cap for badges. */
export function formatUnread(n: number): string {
  return n > 9 ? '9+' : String(n);
}
