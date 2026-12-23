import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

type Look = 'primary' | 'secondary' | 'quiet' | 'board';
const looks: Record<Look, string> = {
  primary: 'bg-sign text-sign-ink hover:bg-sign-press',
  secondary: 'border border-line bg-surface text-ink hover:border-muted',
  quiet: 'text-link underline-offset-4 hover:underline',
  board: 'border border-board-line text-board-ink hover:border-sign hover:text-sign',
};

export const buttonClass = (look: Look = 'primary', extra?: string) =>
  cn(
    'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md px-4 pt-0.5 text-[0.9375rem] font-semibold transition-colors',
    'disabled:cursor-default disabled:opacity-60 [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:-mt-0.5', looks[look], extra,
  );

export function Button({ look, className, busy, children, disabled, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; busy?: boolean }) {
  return (
    <button type="button" className={buttonClass(look, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...p}>
      {children}
    </button>
  );
}
