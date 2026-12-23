import type { Metadata } from 'next';
import Link from 'next/link';
import { PushButton } from '@/components/PushButton';
import { Progress, STATE } from '@/components/Progress';
import { SignIn } from '@/components/shell/SignIn';
import { Page } from '@/components/ui/Page';
import { FlapTime } from '@/components/ui/TimeLeft';
import { requireUserId } from '@/lib/auth/require';
import { listBuilds } from '@/lib/builds/queries';
import { listListings, listListingsQuerySchema } from '@/lib/listings/query';
import { whenOf } from '@/lib/listings/show';
import { getPrefs } from '@/lib/notify/prefs';
import { getPipeline } from '@/lib/pipeline/queries';
import { formatInTz } from '@/lib/time/format';

export const metadata: Metadata = { title: 'Today' };

const More = ({ href, children }: { href: string; children: string }) => <Link href={href} className="py-1 font-semibold text-link hover:underline">{children}</Link>;

/** What the installed phone app opens to: next dates, builds, and what to apply to. */
export default async function TodayPage() {
  const now = new Date();
  const userId = await requireUserId();
  if (!userId) return <SignIn title="Today" what="Your next dates, how your builds are going, and what to apply to." to="/today" />;
  const [{ items }, builds, prefs, best] = await Promise.all([
    getPipeline(userId), listBuilds(userId), getPrefs(userId), listListings(listListingsQuerySchema.parse({ sort: 'value' }), userId),
  ]);
  const dates = items.flatMap((i) => (i.next && i.stage !== 'rejected' ? [{ id: i.listing.id, title: i.listing.title, ...i.next }] : [])).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)).slice(0, 5);
  const mine = new Set(items.map((i) => i.listing.id));
  const picks = best.items.filter((l) => !mine.has(l.id) && whenOf(l, now).kind === 'closes').slice(0, 4);

  return (
    <Page title={formatInTz(now, prefs.tz, { weekday: 'long', day: 'numeric', month: 'long' })}>
      <PushButton />
      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <div className="mb-2 flex items-baseline justify-between"><h2 className="text-xl font-bold">Your next dates</h2><More href="/tracker">My list</More></div>
          {dates.length ? (
            <ol className="on-board overflow-hidden rounded-lg bg-board text-board-ink">
              {dates.map((d, i) => (
                <li key={d.id} className="relative flex items-center gap-4 border-b border-board-line px-4 py-3 last:border-0 hover:bg-board-raise">
                  <div className="w-32 shrink-0"><FlapTime due={d.dueAt} now={now} tz={prefs.tz} row={i} /></div>
                  <div className="min-w-0"><p className="font-bold leading-snug"><Link href={`/h/${d.id}`} className="after:absolute after:inset-0">{d.title}</Link></p><p className="text-sm text-board-muted">{d.name}</p></div>
                </li>
              ))}
            </ol>
          ) : <p className="text-muted">Nothing due. Save a hackathon to see its dates here.</p>}
        </section>
        <section>
          <div className="mb-2 flex items-baseline justify-between"><h2 className="text-xl font-bold">Builds</h2><More href="/builds">All builds</More></div>
          {builds.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
              {builds.slice(0, 5).map((b) => (
                <li key={b.id} className="px-4 py-3">
                  <div className="flex justify-between gap-3"><Link href={`/builds#${b.id}`} className="font-bold hover:underline">{b.name}</Link><span className={`shrink-0 font-semibold ${STATE[b.state].tone}`}>{STATE[b.state].label}</span></div>
                  <Progress percent={b.percent} state={b.state} name={b.name} />
                  {(b.blockers[0] ?? b.inProgress[0] ?? b.next[0]) && <p className="text-sm text-muted">{b.blockers[0] ?? b.inProgress[0] ?? `Next: ${b.next[0]}`}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="text-muted">No project has reported yet. <Link href="/settings#claude-code" className="font-semibold text-link hover:underline">Connect Claude Code</Link></p>}
        </section>
        <section className="lg:col-span-2">
          <div className="mb-2 flex items-baseline justify-between"><h2 className="text-xl font-bold">Worth applying to</h2><More href="/">Full board</More></div>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {picks.map((l) => {
              const w = whenOf(l, now);
              return (
                <li key={l.id} className="relative px-4 py-3">
                  <p className="font-bold leading-snug"><Link href={`/h/${l.id}`} className="after:absolute after:inset-0">{l.title}</Link></p>
                  <p className="text-[0.9375rem] text-muted">{l.valueReasons.map((r) => r.label).join(', ')}{w.kind === 'closes' && `. Closes ${formatInTz(w.at, prefs.tz, { day: 'numeric', month: 'long' })}`}</p>
                </li>
              );
            })}
            {!picks.length && <li className="px-4 py-3 text-muted">Nothing new right now.</li>}
          </ul>
        </section>
      </div>
    </Page>
  );
}
