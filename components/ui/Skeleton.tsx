import type { HTMLAttributes } from 'react';
import { cn } from './cn';

/** Loading placeholder block. Pulses only when the user allows motion. */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn('rounded-md bg-surface-2 motion-safe:animate-pulse', className)} {...props} />;
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-3', i === lines - 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  );
}

/** Mirrors the listing card layout so the page doesn't jump when data lands. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-card border border-border bg-surface p-5', className)} aria-hidden="true">
      <div className="flex items-center gap-2">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-5 w-14" />
      </div>
      <Skeleton className="mt-4 h-5 w-4/5" />
      <SkeletonText lines={2} className="mt-3" />
      <div className="mt-5 flex items-center justify-between">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-8 w-20 rounded-control" />
      </div>
    </div>
  );
}

/** Screen-reader announcement + skeleton grid for list loading states. */
export function SkeletonList({ count = 6, label = 'Loading', className }: { count?: number; label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{label}…</span>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}
