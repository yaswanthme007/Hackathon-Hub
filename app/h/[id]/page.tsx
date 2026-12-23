import type { Metadata } from 'next';
import { ExternalLink } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Dates } from '@/components/Dates';
import { HackathonProjects } from '@/components/HackathonProjects';
import { ManualTools } from '@/components/ManualForm';
import { MyNotes } from '@/components/MyNotes';
import { Reasons } from '@/components/Reasons';
import { StageControl } from '@/components/StageControl';
import { buttonClass } from '@/components/ui/Button';
import { FlapTime } from '@/components/ui/TimeLeft';
import { WinnerList } from '@/components/WinnerList';
import { requireUserId } from '@/lib/auth/require';
import { placeOf, SOURCE_LABEL, whenOf } from '@/lib/listings/show';
import { getPrefs } from '@/lib/notify/prefs';
import { formatInTz } from '@/lib/time/format';
import { getListingDetail, getListingProjects, getListingWinners, listingProjectsSchema } from '@/lib/vault/queries';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await getListingDetail(await requireUserId(), (await params).id);
  return { title: d?.listing.title ?? 'Not found' };
}

const VERB = { closes: 'Closes in', opens: 'Opens in', starts: 'Starts in' } as const;

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const now = new Date();
  const userId = await requireUserId();
  const [d, winners, projects, prefs] = await Promise.all([getListingDetail(userId, id), getListingWinners(userId, id), getListingProjects(userId, id, listingProjectsSchema.parse({})), userId ? getPrefs(userId) : null]);
  if (!d) notFound();
  const { listing: l, milestones, tracked } = d;
  const shown = new Set(projects?.elsewhere ? [] : projects?.items.map((p) => p.uid));
  const similar = (winners ?? []).filter((p) => !shown.has(p.uid)).slice(0, 6);
  const tz = prefs?.tz;
  const w = whenOf(l, now);
  const ai = l.ai;
  const about = l.detail && l.detail.length > (l.description?.length ?? 0) ? l.detail : l.description;
  const manual = l.source === 'manual';
  const canOpen = /^https?:/.test(l.url);

  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <section className="on-board rounded-lg bg-board p-5 text-board-ink sm:p-8">
        <div className="flex flex-col gap-x-14 gap-y-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{l.title}</h1>
            <p className="mt-1 text-board-muted">{[l.organizer, placeOf(l)].filter(Boolean).join(', ')}</p>
            <div className="mt-5">
              <Reasons reasons={l.valueReasons} flags={l.valueFlags} />
              {!l.valueReasons.length && l.prizeText && <p>Prize: {l.prizeText}</p>}
            </div>
          </div>
          <div className="shrink-0">
            {w.kind === 'open' ? <p>No closing date given.<br />Check the page for dates.</p>
              : w.kind === 'expected' ? <p className="max-w-xs"><b>Not open yet.</b><br />Usually opens around {formatInTz(w.at, tz, { month: 'long', year: 'numeric' })}. This is an estimate.</p>
              : <><p className="mb-2 text-board-muted">{w.at > now ? VERB[w.kind] : 'Closed'}</p><FlapTime due={w.at} now={now} tz={tz} size="xl" /></>}
          </div>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {canOpen && (
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={buttonClass('primary')}>
              Open on {SOURCE_LABEL[l.source]} <ExternalLink aria-hidden="true" />
            </a>
          )}
          <StageControl id={l.id} stage={tracked?.stage ?? null} title={l.title} onBoard signedIn={!!userId} />
        </div>
      </section>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-10">
          {!manual && (
            <section>
              <h2 className="text-xl font-bold">In short</h2>
              {ai ? (
                <div className="mt-2 max-w-prose space-y-2">
                  <p>{ai.summary}</p>
                  <p>{ai.whyApply}</p>
                  <p className="text-sm text-muted">Written by AI from the event page on {formatInTz(ai.at, tz, { day: 'numeric', month: 'long' })}. {ai.prizeConfirmed ? 'The prize figure was found on the page.' : 'It could not confirm the prize figure.'} Read the rules before you apply.</p>
                </div>
              ) : <p className="mt-2 max-w-prose text-muted">Not checked by AI yet. The prize and dates come straight from {SOURCE_LABEL[l.source]}.</p>}
            </section>
          )}
          {about && (
            <section>
              <h2 className="text-xl font-bold">About</h2>
              <p className="mt-2 max-w-prose whitespace-pre-line break-words">{about.length > 2500 ? `${about.slice(0, 2500).trimEnd()}…` : about}</p>
            </section>
          )}
          {projects && (
            <section>
              <h2 className="text-xl font-bold">Projects to learn from</h2>
              <HackathonProjects listingId={l.id} first={projects.elsewhere && similar.length ? { ...projects, items: [] } : projects} />
            </section>
          )}
          {similar.length > 0 && (
            <section>
              <h2 className="text-xl font-bold">Similar ideas that won elsewhere</h2>
              <div className="mt-3"><WinnerList items={similar} /></div>
            </section>
          )}
        </div>
        <aside className="space-y-10">
          <Dates listingId={l.id} items={milestones} tz={tz} signedIn={!!userId} />
          {tracked && <MyNotes id={l.id} notes={tracked.notes} links={tracked.chatLinks} muted={tracked.muted} />}
          {manual && userId && <ManualTools listing={{ id: l.id, title: l.title, url: canOpen ? l.url : '', organizer: l.organizer, prizeText: l.prizeText, registrationDeadline: l.registrationDeadline?.toISOString() ?? null, endsAt: l.endsAt?.toISOString() ?? null }} />}
        </aside>
      </div>
    </article>
  );
}
