import type { Metadata } from 'next';
import Link from 'next/link';
import { MatchForm } from '@/components/MatchForm';
import { WinnerList } from '@/components/WinnerList';
import { Button, buttonClass } from '@/components/ui/Button';
import { Field, fieldClass } from '@/components/ui/Field';
import { Empty, Page } from '@/components/ui/Page';
import { requireUserId } from '@/lib/auth/require';
import { browseProjects, projectsQuerySchema } from '@/lib/vault/queries';

export const metadata: Metadata = { title: 'Winners' };

export default async function WinnersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const parsed = projectsQuerySchema.safeParse(await searchParams);
  const q = parsed.success ? parsed.data : projectsQuerySchema.parse({});
  const [userId, { items, total, limit, loose }] = await Promise.all([requireUserId(), browseProjects(q)]);
  const pages = Math.max(1, Math.ceil(total / limit));
  const href = (page: number) => {
    const p = new URLSearchParams(Object.entries({ q: q.q, company: q.company, hackathon: q.hackathon, year: q.year, place: q.place, page }).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]])));
    return `/winners?${p}`;
  };
  return (
    <Page title="Past winners" lead="Search and read what won before. “Win confirmed” means the organiser’s announcement names the project; open any project to see how it was checked.">
      {userId && <MatchForm />}
      <form className="mb-5 grid items-end gap-3 sm:grid-cols-[1fr_12rem_8rem_auto]">
        <Field label="Search winners"><input type="search" name="q" defaultValue={q.q} maxLength={200} placeholder="Topic, tool or name" className={fieldClass} /></Field>
        <Field label="Company"><input name="company" defaultValue={q.company} maxLength={100} className={fieldClass} /></Field>
        <Field label="Year"><input name="year" type="number" min={1990} max={2100} defaultValue={q.year} className={fieldClass} /></Field>
        {q.hackathon && <input type="hidden" name="hackathon" value={q.hackathon} />}
        <Button type="submit" look="secondary">Search</Button>
      </form>
      <p className="mb-2 text-muted">{loose && total > 0 && 'No project has all of those words. These have some of them. '}{total.toLocaleString('en-IN')} {total === 1 ? 'project' : 'projects'}{q.hackathon && <> from {q.hackathon}. <Link href="/winners" className="font-semibold text-link hover:underline">Show all</Link></>}</p>
      {items.length ? <WinnerList items={items} /> : <Empty title="No winners found"><p>Try fewer words, or clear the company and year.</p></Empty>}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-4">
          {q.page > 1 && <Link href={href(q.page - 1)} className={buttonClass('secondary')}>Previous</Link>}
          <span className="text-muted">Page {q.page} of {pages}</span>
          {q.page < pages && <Link href={href(q.page + 1)} className={buttonClass('secondary')}>Next</Link>}
        </nav>
      )}
    </Page>
  );
}
