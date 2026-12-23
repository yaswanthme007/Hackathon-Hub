'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { WinnerCard } from '@/lib/vault/queries';
import { Button } from '@/components/ui/Button';
import { Field, fieldClass } from '@/components/ui/Field';
import { WinnerList } from './WinnerList';

export function MatchForm() {
  const [text, setText] = useState('');
  const [items, setItems] = useState<WinnerCard[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="mb-10 rounded-lg border border-line bg-surface p-5">
      <form onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          setItems((await api<{ items: WinnerCard[] }>('/api/match', 'POST', { text })).items);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'That did not work. Try again.');
        } finally {
          setBusy(false);
        }
      }}>
        <Field label="Your problem statement" hint="Up to 2,000 characters. You can do this 10 times a day.">
          <textarea required maxLength={2000} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the problem statement here" className={`${fieldClass} py-2`} />
        </Field>
        <Button type="submit" busy={busy} className="mt-3">{busy ? 'Finding winners' : 'Find similar winners'}</Button>
      </form>
      {error && <p role="alert" className="mt-3 text-stop">{error}</p>}
      {items && (
        <div className="mt-6">
          <h2 className="mb-2 text-xl font-bold">Similar past winners</h2>
          {items.length ? <WinnerList items={items} /> : <p className="text-muted">Nothing close enough. Try describing the problem in other words.</p>}
        </div>
      )}
    </section>
  );
}
