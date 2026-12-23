import type { Metadata } from 'next';
import Link from 'next/link';
import { AddManual } from '@/components/ManualForm';
import { SignIn } from '@/components/shell/SignIn';
import { STAGE_LABEL, STAGE_ORDER } from '@/lib/pipeline/stages';
import { StageControl } from '@/components/StageControl';
import { buttonClass } from '@/components/ui/Button';
import { Empty, Page } from '@/components/ui/Page';
import { TimeText } from '@/components/ui/TimeLeft';
import { requireUserId } from '@/lib/auth/require';
import { getPrefs } from '@/lib/notify/prefs';
import { getPipeline } from '@/lib/pipeline/queries';

export const metadata: Metadata = { title: 'My list' };

export default async function TrackerPage() {
  const now = new Date();
  const userId = await requireUserId();
  if (!userId) return <SignIn title="My list" what="Everything you saved or applied to, with the next date for each." to="/tracker" />;
  const [{ items, stats }, prefs] = await Promise.all([getPipeline(userId), getPrefs(userId)]);
  const far = Number.MAX_SAFE_INTEGER;
  const sorted = [...items].sort((a, b) => (a.next ? Date.parse(a.next.dueAt) : far) - (b.next ? Date.parse(b.next.dueAt) : far));

  return (
    <Page title="My list" lead={stats.total ? `${stats.applied + stats.shortlisted} in progress, ${stats.saved} still to apply, ${stats.accepted} won or accepted.` : undefined} actions={<AddManual />}>
      {!stats.total && (
        <Empty title="Nothing on your list yet">
          <p>Save something from the board and its dates will show up here, with reminders before each one.</p>
          <p className="mt-4"><Link href="/" className={buttonClass('secondary')}>Go to the board</Link></p>
        </Empty>
      )}
      <div className="space-y-8">
        {STAGE_ORDER.filter((s) => stats[s] > 0).map((stage) => (
          <section key={stage}>
            <h2 className="text-xl font-bold">{stage === 'saved' ? 'Still to apply' : STAGE_LABEL[stage]} <span className="font-normal text-muted">{stats[stage]}</span></h2>
            <ul className="mt-2 overflow-hidden rounded-lg border border-line bg-surface">
              {sorted.filter((i) => i.stage === stage).map(({ listing: l, next }) => (
                <li key={l.id} className="relative flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3 last:border-0 sm:px-5">
                  <div className="min-w-0 flex-1 basis-60">
                    <h3 className="text-lg font-bold leading-snug"><Link href={`/h/${l.id}`} className="after:absolute after:inset-0">{l.title}</Link></h3>
                    <p className="text-[0.9375rem] text-muted">{l.organizer ?? 'Organiser not stated'}</p>
                  </div>
                  <p className="w-52 text-[0.9375rem]">
                    {next ? <><span className="block text-muted">{next.name}</span><TimeText due={next.dueAt} now={now} tz={prefs.tz} /></> : <span className="text-muted">No dates ahead</span>}
                  </p>
                  <div className="relative z-10"><StageControl id={l.id} stage={stage} title={l.title} signedIn /></div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}
