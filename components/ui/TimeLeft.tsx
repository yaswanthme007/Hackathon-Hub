import { formatInTz } from '@/lib/time/format';
import { timeLeft } from '@/lib/time/left';
import { cn } from './cn';

const boardTone = { over: 'text-board-muted', stop: 'text-board-stop', soon: 'text-sign', calm: 'text-board-ink' };
const tone = { over: 'text-muted', stop: 'text-stop', soon: 'text-soon', calm: 'text-ink' };

/** Split-flap time left, for the board only. */
export function FlapTime({ due, now, tz, row = 0 }: { due: Date | string; now: Date; tz?: string; row?: number }) {
  const t = timeLeft(due, now);
  return (
    <span className="flex items-center gap-2" style={{ '--row': Math.min(row, 12) } as React.CSSProperties}>
      <span className="sr-only">{`${t.value} ${t.unit} left, ${formatInTz(due, tz)}`}</span>
      <span aria-hidden="true" className={cn('flex gap-0.5 text-xl', boardTone[t.tone])}>
        {String(t.value).padStart(2, '0').split('').map((d, i) => <span key={i} className="flap">{d}</span>)}
      </span>
      <span aria-hidden="true" className="text-sm leading-tight text-board-muted">
        {t.unit}
        <br />
        {formatInTz(due, tz, { day: 'numeric', month: 'short' })}
      </span>
    </span>
  );
}

/** The same fact in plain text, for quiet surfaces. */
export function TimeText({ due, now, tz, className }: { due: Date | string; now: Date; tz?: string; className?: string }) {
  const t = timeLeft(due, now);
  return (
    <time dateTime={new Date(due).toISOString()} title={formatInTz(due, tz)} className={cn('whitespace-nowrap font-bold', tone[t.tone], className)}>
      {t.tone === 'over' ? 'Passed' : `${t.value} ${t.unit} left`}
    </time>
  );
}
