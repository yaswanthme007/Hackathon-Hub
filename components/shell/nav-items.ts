import { Bell, Hammer, ListChecks, Plane, Settings, Sun, Trophy, type LucideIcon } from 'lucide-react';

export type NavItem = { href: string; label: string; icon: LucideIcon; phone: boolean };
export const NAV: NavItem[] = [
  { href: '/today', label: 'Today', icon: Sun, phone: true },
  { href: '/', label: 'Board', icon: Plane, phone: true },
  { href: '/tracker', label: 'My list', icon: ListChecks, phone: true },
  { href: '/builds', label: 'Builds', icon: Hammer, phone: true },
  { href: '/winners', label: 'Winners', icon: Trophy, phone: false },
  { href: '/inbox', label: 'Inbox', icon: Bell, phone: true },
  { href: '/settings', label: 'Settings', icon: Settings, phone: false },
];
export const isActive = (href: string, path: string) => (href === '/' ? path === '/' || path.startsWith('/h/') : path.startsWith(href));
