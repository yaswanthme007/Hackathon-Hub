import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BadgeVariant = 'neutral' | 'accent' | 'danger' | 'warning' | 'success' | 'outline';

const variants: Record<BadgeVariant, string> = {
  neutral: 'bg-surface-2 text-fg-muted ring-border',
  accent: 'bg-accent-soft text-violet-300 ring-violet-500/25',
  danger: 'bg-danger-soft text-red-300 ring-red-500/25',
  warning: 'bg-warning-soft text-amber-300 ring-amber-500/25',
  success: 'bg-success-soft text-green-300 ring-green-500/25',
  outline: 'bg-transparent text-fg-muted ring-border-strong',
};

const dots: Record<BadgeVariant, string> = {
  neutral: 'bg-fg-subtle',
  accent: 'bg-violet-400',
  danger: 'bg-red-400',
  warning: 'bg-amber-400',
  success: 'bg-green-400',
  outline: 'bg-fg-subtle',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  /** Leading status dot. */
  dot?: boolean;
}

export function Badge({ variant = 'neutral', dot = false, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-badge px-2 text-xs font-medium ring-1 ring-inset [&_svg]:size-3',
        variants[variant],
        className,
      )}
      {...props}
    >
      {dot && <span className={cn('size-1.5 rounded-full', dots[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}
