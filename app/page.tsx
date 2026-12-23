import Link from 'next/link';
import { Board } from '@/components/Board';
import { BoardFilters, boardHref } from '@/components/BoardFilters';
import { buttonClass } from '@/components/ui/Button';
import { Empty, Page } from '@/components/ui/Page';
import { requireUserId } from '@/lib/auth/require';
import { LIMIT, listListings, listListingsQuerySchema } from '@/lib/listings/query';
import { getPrefs } from '@/lib/notify/prefs';
import { getStages } from '@/lib/pipeline/queries';

export default async function BoardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const now = new Date();
  const parsed = listListingsQuerySchema.safeParse(await searchParams);
  const q = parsed.success ? parsed.data : listListingsQuerySchema.parse({});
  const userId = await requireUserId();
  const [{ items, total }, stages, prefs] = await Promise.all([
    listListings(q, userId), userId ? getStages(userId) : new Map(), userId ? getPrefs(userId) : null,
  ]);
  const noun = q.kind === 'event' ? 'tech event' : 'hackathon';
  const plural = total === 1 ? noun : `${noun}s`;
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const filtered = !!(q.search || q.reason || q.place);

  return (
    <Page
      title={q.show === 'all' ? `All ${total} ${plural}` : `${total} ${plural} worth applying to`}
      lead={q.kind === 'event' ? 'Big tech and hiring events in Chennai, Bengaluru and Hyderabad.' : 'High cash, a job or internship, big tech, or a paid trip abroad. Everything else is left out.'}
    >
      <BoardFilters q={q} />
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
        <span>
          <span className="text-muted">Order: </span>
          {([['value', 'best first'], ['deadline', 'closing first'], ['newest', 'newest first']] as const).map(([v, t], i) => (
            <span key={v}>
              {i > 0 && ', '}
              {q.sort === v ? <b>{t}</b> : <Link href={boardHref(q, { sort: v })} scroll={false} className="text-link hover:underline">{t}</Link>}
            </span>
          ))}
        </span>
        <Link href={boardHref(q, { show: q.show === 'all' ? 'worth' : 'all' })} scroll={false} className="text-link hover:underline">
          {q.show === 'all' ? 'Show only the ones worth it' : 'Show everything found'}
        </Link>
      </div>
      {items.length ? (
        <Board items={items} stages={stages} now={now} tz={prefs?.tz} signedIn={!!userId} caption={`${total} ${plural}`} />
      ) : (
        <Empty title={filtered ? 'Nothing matches these filters' : `No ${noun}s worth it right now`}>
          <p>{filtered ? 'Clear a filter, or look at everything that was found.' : 'New ones are checked every morning. You will get a notification when something good turns up.'}</p>
          <p className="mt-4"><Link href={filtered ? boardHref(q, { search: undefined, reason: undefined, place: undefined }) : boardHref(q, { show: 'all' })} className={buttonClass('secondary')}>{filtered ? 'Clear filters' : 'Show everything found'}</Link></p>
        </Empty>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-4">
          {q.page > 1 && <Link className={buttonClass('secondary')} href={boardHref(q, { page: q.page - 1 })}>Previous</Link>}
          <span className="text-muted">Page {q.page} of {pages}</span>
          {q.page < pages && <Link className={buttonClass('secondary')} href={boardHref(q, { page: q.page + 1 })}>Next</Link>}
        </nav>
      )}
    </Page>
  );
}
