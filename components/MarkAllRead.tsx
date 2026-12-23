'use client';
import { api } from '@/lib/client';
import { Button } from '@/components/ui/Button';
import { useAction } from './useAction';

export function MarkAllRead() {
  const { run, busy, error } = useAction();
  return (
    <div>
      <Button look="secondary" busy={busy} onClick={() => run(() => api('/api/me/notifications', 'PATCH', { all: true }))}>Mark all read</Button>
      {error && <p role="alert" className="text-sm text-stop">{error}</p>}
    </div>
  );
}
