'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client';
import { Button } from '@/components/ui/Button';
import { Field, fieldClass } from '@/components/ui/Field';
import { useAction } from './useAction';

export type ManualValues = { title: string; url: string; organizer: string | null; prizeText: string | null; registrationDeadline: string | null; endsAt: string | null };
type Fetched = { title: string | null; organizer: string | null; end_date: string | null };

/** ISO to the value a datetime-local input wants, in this device's time zone. */
const toLocal = (iso: string | null) => {
  if (!iso || Number.isNaN(Date.parse(iso))) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function Fields({ initial, submit, onSubmit, busy, autofill }: { initial?: ManualValues; submit: string; busy: boolean; autofill?: boolean; onSubmit: (v: Record<string, unknown>) => void }) {
  const [v, setV] = useState({ title: initial?.title ?? '', url: initial?.url ?? '', organizer: initial?.organizer ?? '', prizeText: initial?.prizeText ?? '', registrationDeadline: toLocal(initial?.registrationDeadline ?? null), endsAt: toLocal(initial?.endsAt ?? null) });
  const [filling, setFilling] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const bind = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((p) => ({ ...p, [k]: e.target.value })), className: fieldClass });
  const fill = async () => {
    setFilling(true);
    setNote(null);
    try {
      const r = await api<Fetched>(`/api/hackathons/fetch-url?url=${encodeURIComponent(v.url)}`);
      setV((p) => ({ ...p, title: p.title || (r.title ?? ''), organizer: p.organizer || (r.organizer ?? ''), endsAt: p.endsAt || toLocal(r.end_date) }));
      setNote('Filled in what the page says. Check the dates.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not read that page.');
    } finally {
      setFilling(false);
    }
  };
  const iso = (s: string) => (s ? new Date(s).toISOString() : null);
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      onSubmit({ title: v.title, ...(v.url ? { url: v.url } : {}), organizer: v.organizer || null, prizeText: v.prizeText || null, registrationDeadline: iso(v.registrationDeadline), endsAt: iso(v.endsAt) });
    }}>
      <Field label="Link"><input type="url" placeholder="https://" {...bind('url')} /></Field>
      {autofill && v.url && <Button look="secondary" busy={filling} onClick={fill}>{filling ? 'Reading the page' : 'Fill in from the page'}</Button>}
      {note && <p role="status" className="text-sm text-muted">{note}</p>}
      <Field label="Name"><input required maxLength={200} {...bind('title')} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Organiser"><input maxLength={200} {...bind('organizer')} /></Field>
        <Field label="Prize"><input maxLength={200} {...bind('prizeText')} /></Field>
        <Field label="Registration closes"><input type="datetime-local" {...bind('registrationDeadline')} /></Field>
        <Field label="Submission closes"><input type="datetime-local" {...bind('endsAt')} /></Field>
      </div>
      <Button type="submit" busy={busy}>{submit}</Button>
    </form>
  );
}

export function AddManual() {
  const [open, setOpen] = useState(false);
  const { run, busy, error } = useAction();
  if (!open) return <Button onClick={() => setOpen(true)}>Add one yourself</Button>;
  return (
    <div className="w-full rounded-lg border border-line bg-surface p-5 sm:w-[34rem]">
      <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold">Add one yourself</h2><Button look="quiet" className="px-2" onClick={() => setOpen(false)}>Close</Button></div>
      <Fields autofill submit="Add to my list" busy={busy} onSubmit={async (v) => { if (await run(() => api('/api/me/manual-listing', 'POST', { ...v, stage: 'applied' }))) setOpen(false); }} />
      {error && <p role="alert" className="mt-2 text-sm text-stop">{error}</p>}
    </div>
  );
}

export function ManualTools({ listing }: { listing: ManualValues & { id: string } }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const { run, busy, error } = useAction();
  const path = `/api/me/manual-listing/${listing.id}`;
  return (
    <section>
      <h2 className="text-xl font-bold">You added this one</h2>
      {editing ? <div className="mt-2"><Fields initial={listing} submit="Save changes" busy={busy} onSubmit={async (v) => { if (await run(() => api(path, 'PATCH', v))) setEditing(false); }} /></div> : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button look="secondary" onClick={() => setEditing(true)}>Edit</Button>
          <Button look="secondary" busy={busy} className={sure ? 'text-stop' : undefined} onClick={async () => { if (!sure) setSure(true); else if (await run(() => api(path, 'DELETE'))) router.push('/tracker'); }}>{sure ? 'Delete for good?' : 'Delete'}</Button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-stop">{error}</p>}
    </section>
  );
}
