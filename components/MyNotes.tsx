'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { ChatLink } from '@/lib/pipeline/schemas';
import { Button } from '@/components/ui/Button';
import { Field, fieldClass } from '@/components/ui/Field';
import { useAction } from './useAction';

const platformOf = (url: string): ChatLink['platform'] => (/chatgpt\.com|openai\.com/.test(url) ? 'chatgpt' : /claude\.ai/.test(url) ? 'claude' : 'other');

export function MyNotes({ id, notes, links, muted }: { id: string; notes: string | null; links: ChatLink[]; muted: boolean }) {
  const { run, busy, error } = useAction();
  const [text, setText] = useState(notes ?? '');
  const patch = (body: object) => run(() => api(`/api/me/listings/${id}`, 'PATCH', body));
  return (
    <section>
      <h2 className="text-xl font-bold">My notes</h2>
      <textarea aria-label="My notes" value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} rows={5} placeholder="Team, idea, problem statement" className={`${fieldClass} mt-2 py-2`} />
      {text !== (notes ?? '') && <Button className="mt-2" busy={busy} onClick={() => patch({ notes: text || null })}>Save notes</Button>}
      <h3 className="mt-5 font-bold">Links</h3>
      <ul className="mt-1">
        {links.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-2">
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate py-1.5 text-link hover:underline">{l.label || l.url}</a>
            <Button look="quiet" className="px-2" busy={busy} aria-label={`Remove link ${l.label}`} onClick={() => patch({ chatLinks: links.filter((x) => x.id !== l.id) })}>Remove</Button>
          </li>
        ))}
      </ul>
      <form className="mt-2 space-y-2" onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const url = String(f.get('url'));
        if (await patch({ chatLinks: [...links, { id: crypto.randomUUID(), url, label: String(f.get('label')).trim() || new URL(url).hostname, platform: platformOf(url) }] })) form.reset();
      }}>
        <Field label="Add a link"><input name="url" type="url" required placeholder="https://" className={fieldClass} /></Field>
        <div className="flex gap-2"><input name="label" aria-label="Link name" placeholder="Name, for example Claude chat" maxLength={80} className={fieldClass} /><Button type="submit" look="secondary" busy={busy}>Add</Button></div>
      </form>
      <label className="mt-5 flex items-center gap-3">
        <input type="checkbox" checked={muted} disabled={busy} onChange={(e) => patch({ muted: e.target.checked })} className="size-5 accent-[var(--ink)]" />
        No reminders for this one
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-stop">{error}</p>}
    </section>
  );
}
