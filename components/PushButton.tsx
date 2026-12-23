'use client';
import { Button } from '@/components/ui/Button';
import { usePush } from './push';

/** A nudge on Today, gone once this device gets notifications. */
export function PushButton() {
  const { state, busy, error, turnOn } = usePush();
  if (state !== 'off' && state !== 'needs-install') return null;
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-sign bg-surface px-4 py-3">
      <p className="max-w-prose">{state === 'off' ? 'Get a notification before each closing date and when a build finishes.' : 'To get notifications on this iPhone, tap Share, then Add to Home Screen, and open the app from there.'}</p>
      {state === 'off' && <Button busy={busy} onClick={turnOn}>Turn on notifications</Button>}
      {error && <p role="alert" className="w-full text-sm text-stop">{error}</p>}
    </div>
  );
}
