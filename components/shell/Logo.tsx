import { Zap } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/components/ui/cn';

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link
      href="/"
      className={cn('flex items-center gap-2.5 rounded-control text-fg', className)}
      aria-label="HackathonHub home"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent text-accent-fg" aria-hidden="true">
        <Zap className="size-4" strokeWidth={2.5} />
      </span>
      {!compact && <span className="text-[15px] font-semibold tracking-tight">HackathonHub</span>}
    </Link>
  );
}
