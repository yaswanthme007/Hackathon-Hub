import { AlertTriangle, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  /** Lucide icon element; defaults per tone. */
  icon?: ReactNode;
  /** Buttons / links. */
  action?: ReactNode;
  /** `error` = failed load: red icon + role="alert". */
  tone?: 'neutral' | 'error';
  className?: string;
}

/** Empty and error states for lists and pages. */
export function EmptyState({ title, description, icon, action, tone = 'neutral', className }: EmptyStateProps) {
  const isError = tone === 'error';
  return (
    <div
      role={isError ? 'alert' : undefined}
      className={cn(
        'flex flex-col items-center justify-center rounded-card border border-dashed border-border px-6 py-14 text-center',
        className,
      )}
    >
      <div
        className={cn(
          'mb-4 flex size-11 items-center justify-center rounded-full ring-1 ring-inset [&_svg]:size-5',
          isError ? 'bg-danger-soft text-danger ring-red-500/25' : 'bg-surface-2 text-fg-muted ring-border',
        )}
        aria-hidden="true"
      >
        {icon ?? (isError ? <AlertTriangle /> : <Inbox />)}
      </div>
      <h2 className="text-[15px] font-semibold text-fg">{title}</h2>
      {description && <p className="mt-1.5 max-w-sm text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
