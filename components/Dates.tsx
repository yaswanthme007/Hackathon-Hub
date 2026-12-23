'use client';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { MilestoneView } from '@/lib/milestones/queries';
import { formatInTz } from '@/lib/time/format';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Field, fieldClass } from '@/components/ui/Field';
import { useAction } from './useAction';

export function Dates({ listingId, items, tz, signedIn }: { listingId: string; items: MilestoneView[]; tz?: string; signedIn: boolean }) {
  const { run, busy, error } = useAction();
  const [adding, setAdding] = useState(false);
  return (
    <section>
      <h2 className="text-xl font-bold">Dates</h2>
      {items.length === 0 && <p className="mt-2 text-muted">No dates yet.</p>}
      <ul className="mt-2 divide-y divide-line">
        {items.map((m) => (
          <li key={m.id} className="flex items-start gap-3 py-2.5">
            {signedIn && (
              <input type="checkbox" checked={m.done} disabled={busy} aria-label={`${m.name} done`} className="mt-1 size-5 shrink-0 accent-[var(--go)]"
                onChange={(e) => run(() => api(`/api/me/milestones/${m.id}`, 'PATCH', { done: e.target.checked }))} />
            )}
            <div className="min-w-0 flex-1">
              <p className={cn('font-semibold', m.done && 'text-muted line-through')}>{m.name}{m.isEstimated && <span className="font-normal text-muted"> (estimate)</span>}</p>
              <p className="text-sm text-muted">{formatInTz(m.dueAt, tz)}</p>
            </div>
            {!m.shared && (
              <button type="button" disabled={busy} aria-label={`Delete ${m.name}`} className="grid size-10 cursor-pointer place-items-center text-muted hover:text-stop" onClick={() => run(() => api(`/api/me/milestones/${m.id}`, 'DELETE'))}>
                <Trash2 className="size-4.5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {signedIn && !adding && <Button look="secondary" className="mt-3" onClick={() => setAdding(true)}>Add a date</Button>}
      {adding && (
        <form className="mt-3 space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await run(() => api(`/api/me/listings/${listingId}/milestones`, 'POST', { kind: 'round', name: f.get('name'), dueAt: new Date(String(f.get('due'))).toISOString() }))) setAdding(false);
        }}>
          <Field label="What is due"><input name="name" required maxLength={120} placeholder="Round 2 pitch deck" className={fieldClass} /></Field>
          <Field label="When"><input name="due" type="datetime-local" required className={fieldClass} /></Field>
          <div className="flex gap-2"><Button type="submit" busy={busy}>Add date</Button><Button look="secondary" onClick={() => setAdding(false)}>Cancel</Button></div>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-stop">{error}</p>}
    </section>
  );
}
