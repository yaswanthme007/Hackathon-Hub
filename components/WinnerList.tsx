'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, ChevronDown } from 'lucide-react';
import { api } from '@/lib/client';
import type { Story, WinnerCard } from '@/lib/vault/queries';
import { wonLine } from '@/lib/vault/show';
import { ProjectLinks } from './ProjectLinks';
import { ProjectStory } from './ProjectStory';

export function WinnerList({ items }: { items: WinnerCard[] }) {
  return <ul className="divide-y divide-line border-y border-line">{items.map((w) => <Winner key={w.uid} w={w} />)}</ul>;
}

function Winner({ w }: { w: WinnerCard }) {
  const [open, setOpen] = useState(false);
  const [story, setStory] = useState<Story | null | undefined>();
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    setError(null);
    try {
      setStory((await api<{ story: Story | null }>(`/api/projects/${encodeURIComponent(w.uid)}/story`)).story);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    }
  };
  const toggle = () => {
    if (!open && story === undefined) void load();
    setOpen(!open);
  };
  const panel = `read-${w.uid}`;
  return (
    <li className="py-4">
      <h3 className="text-lg font-bold leading-snug"><Link href={`/winners/${encodeURIComponent(w.uid)}`} className="hover:underline">{w.title}</Link></h3>
      {w.tagline && <p className="max-w-prose">{w.tagline}</p>}
      <p className="mt-1 text-sm text-muted">{wonLine(w)}</p>
      {w.verified === 'announcement' && <p className="flex items-center gap-1.5 text-sm font-semibold text-go"><BadgeCheck className="-mt-0.5 size-4 shrink-0" aria-hidden="true" />Win confirmed</p>}
      {w.verified === 'unconfirmed' && <p className="text-sm font-semibold text-soon">Win not confirmed</p>}
      {w.tags.length > 0 && <p className="text-sm text-muted">Built with {w.tags.slice(0, 6).join(', ')}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-x-4">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panel} className="inline-flex cursor-pointer items-center gap-1 py-1 text-[0.9375rem] font-semibold text-link hover:underline">
          {open ? 'Close' : 'Read here'}<ChevronDown aria-hidden="true" className={`-mt-0.5 size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <ProjectLinks links={w.links} />
      </div>
      <div id={panel} hidden={!open} className="mt-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
        {open && (error ? <p role="alert" className="text-stop">{error} <button type="button" onClick={() => void load()} className="cursor-pointer font-semibold underline">Try again</button></p>
          : story === undefined ? <p role="status" className="text-muted">Loading the write-up</p>
          : <ProjectStory project={w} story={story} />)}
      </div>
    </li>
  );
}
