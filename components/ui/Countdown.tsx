'use client';

import { AlertCircle, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatInTz, relativeCountdown, urgency, DEFAULT_TZ, type Urgency } from '@/lib/time/format';
import { cn } from './cn';

export interface CountdownProps {
  due: string | Date;
  /** Fixed "now" (tests, previews). When given, the countdown does not tick. */
  now?: Date;
  /** Milestone name shown before the time, e.g. "Submissions close". */
  label?: string;
  /** Time zone for the absolute date in the tooltip. */
  tz?: string;
  className?: string;
}

const tone: Record<Urgency, string> = {
  red: 'bg-danger-soft text-red-300 ring-red-500/25',
  amber: 'bg-warning-soft text-amber-300 ring-amber-500/25',
  none: 'bg-surface-2 text-fg-muted ring-border',
};

/**
 * Countdown to a milestone. Colour encodes urgency (red < 24 h or overdue,
 * amber < 72 h); red also swaps the icon so colour isn't the only signal.
 * Re-renders every 60 s on the client.
 */
export function Countdown({ due, now, label, tz = DEFAULT_TZ, className }: CountdownProps) {
  const [tick, setTick] = useState(() => new Date());

  useEffect(() => {
    if (now) return;
    const id = window.setInterval(() => setTick(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, [now]);

  const current = now ?? tick;
  const text = relativeCountdown(due, current);
  const level = urgency(due, current);
  const overdue = text === 'overdue';
  const dueDate = due instanceof Date ? due : new Date(due);
  const absolute = formatInTz(dueDate, tz);
  const Icon = level === 'red' ? AlertCircle : Clock;

  return (
    <time
      dateTime={Number.isNaN(dueDate.getTime()) ? undefined : dueDate.toISOString()}
      title={absolute}
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-badge px-2 text-xs font-medium ring-1 ring-inset',
        tone[level],
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label && <span className="font-normal opacity-85">{label}</span>}
      <span className="tabular font-semibold" suppressHydrationWarning>
        {overdue ? (label ? '· overdue' : 'Overdue') : label ? `in ${text}` : text}
      </span>
      <span className="sr-only">, {absolute}</span>
    </time>
  );
}
