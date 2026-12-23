import type { ReactNode } from 'react';
import { cn } from './cn';

export const fieldClass =
  'min-h-10 w-full rounded-md border border-line bg-surface px-3 pt-0.5 text-ink placeholder:text-muted hover:border-muted disabled:opacity-60';

/** A label that wraps its control, so no ids are needed. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}
