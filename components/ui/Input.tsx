'use client';

import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export const fieldClasses =
  'h-9 w-full rounded-control border border-border bg-surface-2 px-3 text-sm text-fg placeholder:text-fg-subtle ' +
  'transition-colors duration-150 hover:border-border-strong ' +
  'focus-visible:border-accent-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent-ring/40 ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-red-500/70';

export interface FieldProps {
  /** Visible label. Use `hideLabel` to keep it for screen readers only. */
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
}

export function FieldShell({
  id,
  label,
  hideLabel,
  hint,
  error,
  children,
  className,
}: FieldProps & { id: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn('text-[13px] font-medium text-fg-muted', hideLabel && 'sr-only')}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'>, FieldProps {
  leftIcon?: ReactNode;
  wrapperClassName?: string;
}

export function Input({ label, hideLabel, hint, error, leftIcon, id, className, wrapperClassName, ...props }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <FieldShell id={inputId} label={label} hideLabel={hideLabel} hint={hint} error={error} className={wrapperClassName}>
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-fg-subtle [&_svg]:size-4" aria-hidden="true">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(fieldClasses, leftIcon ? 'pl-9' : undefined, className)}
          {...props}
        />
      </div>
    </FieldShell>
  );
}
