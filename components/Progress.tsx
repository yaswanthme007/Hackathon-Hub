import { cn } from '@/components/ui/cn';

export const STATE = {
  building: { label: 'Building', tone: 'text-link', bar: 'bg-link' },
  blocked: { label: 'Needs you', tone: 'text-stop', bar: 'bg-stop' },
  finished: { label: 'Finished', tone: 'text-go', bar: 'bg-go' },
} as const;

export function Progress({ percent, state, name, className }: { percent: number; state: keyof typeof STATE; name: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${name} progress`} className="h-3 flex-1 overflow-hidden rounded-sm bg-line">
        <div className={cn('h-full', STATE[state].bar)} style={{ width: `${percent}%` }} />
      </div>
      <span className="w-14 text-right text-xl font-extrabold">{percent}%</span>
    </div>
  );
}
