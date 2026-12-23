'use client';
import { useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { ListingProject, ListingProjects } from '@/lib/vault/queries';
import { groupTitle } from '@/lib/vault/show';
import { Button } from './ui/Button';
import { Field, fieldClass } from './ui/Field';
import { WinnerList } from './WinnerList';

/** Past projects on a hackathon's own page: this organiser's first, and a search over all of them. */
export function HackathonProjects({ listingId, first }: { listingId: string; first: ListingProjects }) {
  const [found, setFound] = useState(first);
  const [words, setWords] = useState('');
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0); // an older, slower answer must not replace a newer one

  const load = async (q: string, page: number) => {
    const mine = ++turn.current;
    setBusy(true);
    setError(null);
    try {
      const r = await api<ListingProjects>(`/api/listings/${listingId}/projects?${new URLSearchParams({ q, page: String(page) })}`);
      if (mine !== turn.current) return;
      setFound((old) => (page > 1 ? { ...r, items: [...old.items, ...r.items] } : r));
      setAsked(q);
    } catch (e) {
      if (mine === turn.current) setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  };
  const clear = () => { turn.current++; setWords(''); setAsked(''); setFound(first); setError(null); setBusy(false); };

  const groups: { from: ListingProject['from']; items: ListingProject[] }[] = [];
  for (const p of found.items) {
    if (groups.at(-1)?.from === p.from) groups.at(-1)!.items.push(p);
    else groups.push({ from: p.from, items: [p] });
  }
  return (
    <div>
      <form role="search" onSubmit={(e) => { e.preventDefault(); if (words.trim()) void load(words.trim(), 1); else clear(); }} className="mt-3 flex flex-wrap items-end gap-3">
        <Field label="Search past projects" className="min-w-0 grow basis-64">
          <input type="search" value={words} maxLength={200} onChange={(e) => { setWords(e.target.value); if (!e.target.value && asked) clear(); }} placeholder="Topic, tool or project name" className={fieldClass} />
        </Field>
        <Button type="submit" look="secondary" aria-busy={busy}>{busy ? 'Searching' : 'Search'}</Button>
      </form>
      {error && <p role="alert" className="mt-3 text-stop">{error}</p>}
      <p role="status" className="mt-3 text-muted">
        {asked && found.loose && found.total ? `No project has all of those words. ${found.total.toLocaleString('en-IN')} have some of them.` : asked ? `${found.total.toLocaleString('en-IN')} ${found.total === 1 ? 'project matches' : 'projects match'} “${asked}”` : found.elsewhere ? `We hold no projects from this organiser. ${found.items.length ? 'Read recent first-place winners below, or search for your topic.' : 'Search for your topic to read winners from other hackathons.'}` : `${found.total.toLocaleString('en-IN')} from this organiser or its earlier editions, closest to this hackathon’s topic first`}
      </p>
      {groups.map((g) => (
        <section key={g.from ?? 'other'} className="mt-5">
          <h3 className="mb-2 font-bold">{found.elsewhere ? 'First places at other hackathons' : groupTitle(g.from, found.company)}</h3>
          <WinnerList items={g.items} />
        </section>
      ))}
      {found.items.length > 0 && found.items.length < found.total && <Button look="secondary" busy={busy} className="mt-4" onClick={() => void load(asked, found.page + 1)}>Show more</Button>}
    </div>
  );
}
