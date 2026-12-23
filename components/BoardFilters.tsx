import { Search } from 'lucide-react';
import Link from 'next/link';
import { fieldClass } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import type { ListListingsQuery } from '@/lib/listings/query';

const DEFAULTS: Partial<ListListingsQuery> = { kind: 'hackathon', show: 'worth', sort: 'value', page: 1 };

/** Link to the board with some filters changed. Default values stay out of the address. */
export function boardHref(q: ListListingsQuery, patch: Partial<Record<keyof ListListingsQuery, string | number | undefined>>): string {
  const p = new URLSearchParams();
  for (const k of ['kind', 'reason', 'place', 'sort', 'show', 'search', 'page'] as const) {
    const v = k in patch ? patch[k] : k === 'page' ? undefined : q[k];
    if (v !== undefined && v !== '' && v !== DEFAULTS[k]) p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `/?${s}` : '/';
}

const REASONS = [[undefined, 'Any reason'], ['cash', 'Cash'], ['career', 'Job or internship'], ['bigtech', 'Big tech'], ['abroad', 'Trip abroad']] as const;
const PLACES = [[undefined, 'Anywhere'], ['online', 'Online'], ['chennai', 'Chennai'], ['bengaluru', 'Bengaluru'], ['hyderabad', 'Hyderabad']] as const;

function Choices({ label, options, value, href }: { label: string; options: readonly (readonly [string | undefined, string])[]; value: string | undefined; href: (v: string | undefined) => string }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      {options.map(([v, text]) => (
        <Link key={text} href={href(v)} scroll={false} aria-current={v === value ? 'true' : undefined}
          className={cn('flex min-h-10 shrink-0 items-center rounded-md border px-3 pt-0.5 text-[0.9375rem] font-semibold', v === value ? 'border-ink bg-ink text-floor' : 'border-line bg-surface text-muted hover:border-muted hover:text-ink')}>
          {text}
        </Link>
      ))}
    </div>
  );
}

export function BoardFilters({ q }: { q: ListListingsQuery }) {
  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Choices label="Type" options={[['hackathon', 'Hackathons'], ['event', 'Tech events']]} value={q.kind} href={(v) => boardHref(q, { kind: v })} />
        <form action="/" role="search" className="flex w-full gap-2 sm:w-80">
          {(['kind', 'reason', 'place', 'sort', 'show'] as const).map((k) => q[k] !== undefined && q[k] !== DEFAULTS[k] && <input key={k} type="hidden" name={k} value={q[k]} />)}
          <input type="search" name="search" defaultValue={q.search} aria-label="Search" placeholder="Search by name or topic" className={fieldClass} />
          <Button type="submit" look="secondary" aria-label="Search"><Search aria-hidden="true" /></Button>
        </form>
      </div>
      <div className="space-y-2 lg:flex lg:justify-between lg:space-y-0">
        <Choices label="Why it is worth it" options={REASONS} value={q.reason} href={(v) => boardHref(q, { reason: v })} />
        <Choices label="Where" options={PLACES} value={q.place} href={(v) => boardHref(q, { place: v })} />
      </div>
    </div>
  );
}
