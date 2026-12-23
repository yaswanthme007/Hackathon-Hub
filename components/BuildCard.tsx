'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { BuildView } from '@/lib/builds/queries';
import { formatInTz } from '@/lib/time/format';
import { Button } from '@/components/ui/Button';
import { Field, fieldClass } from '@/components/ui/Field';
import { Progress, STATE } from './Progress';
import { useAction } from './useAction';

function Items({ title, items, strong }: { title: string; items: string[]; strong?: boolean }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className={strong ? 'font-bold text-stop' : 'font-bold'}>{title}</h3>
      <ul className="mt-1 space-y-1">{items.slice(0, 5).map((t, i) => <li key={i} className="break-words">{t}</li>)}</ul>
      {items.length > 5 && <p className="mt-1 text-sm text-muted">and {items.length - 5} more</p>}
    </div>
  );
}

export function BuildCard({ build: b, choices, tz }: { build: BuildView; choices: { id: string; title: string }[]; tz: string }) {
  const { run, busy, error } = useAction();
  const [sure, setSure] = useState(false);
  return (
    <article id={b.id} className="rounded-lg border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="text-2xl font-extrabold tracking-tight">{b.name}</h2>
        <p className={`font-bold ${STATE[b.state].tone}`}>{STATE[b.state].label}</p>
      </div>
      {b.goal && <p className="max-w-prose text-muted">{b.goal}</p>}
      <Progress percent={b.percent} state={b.state} name={b.name} className="mt-4" />
      {b.listing && <p className="mt-3">For <Link href={`/h/${b.listing.id}`} className="font-semibold text-link hover:underline">{b.listing.title}</Link>{b.listing.due && <span className="text-muted">, due {formatInTz(b.listing.due, tz, { day: 'numeric', month: 'long' })}</span>}</p>}
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <Items title="Waiting on you" items={b.blockers} strong />
        <Items title="Working on" items={b.inProgress} />
        <Items title="Next" items={b.next} />
        <Items title="Done" items={b.done} />
      </div>
      <details className="mt-5 border-t border-line pt-3">
        <summary className="cursor-pointer py-1 font-semibold text-link">History and settings</summary>
        <ul className="mt-2 space-y-1 text-[0.9375rem]">
          {b.log.map((u) => <li key={u.id}><span className="text-muted">{formatInTz(u.at, tz, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span> {u.percent}%, {u.note}</li>)}
        </ul>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label="Which hackathon is this for?" className="min-w-60 flex-1">
            <select value={b.listing?.id ?? ''} disabled={busy} className={fieldClass} onChange={(e) => run(() => api(`/api/me/builds/${b.id}`, 'PATCH', { listingId: e.target.value || null }))}>
              <option value="">Not linked</option>
              {choices.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </Field>
          <Button look="secondary" busy={busy} className={sure ? 'text-stop' : undefined} onClick={() => (sure ? run(() => api(`/api/me/builds/${b.id}`, 'DELETE')) : setSure(true))}>{sure ? 'Remove for good?' : 'Remove'}</Button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-stop">{error}</p>}
      </details>
    </article>
  );
}
