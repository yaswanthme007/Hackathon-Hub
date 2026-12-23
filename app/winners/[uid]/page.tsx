import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { BadgeCheck, CircleHelp } from 'lucide-react';
import { ProjectLinks } from '@/components/ProjectLinks';
import { ProjectStory } from '@/components/ProjectStory';
import { requireUserId } from '@/lib/auth/require';
import { getProject, getStory, type WinnerCard } from '@/lib/vault/queries';
import { PROOF, wonLine } from '@/lib/vault/show';

type Props = { params: Promise<{ uid: string }> };
const find = async (params: Props['params']) => getProject(decodeURIComponent((await params).uid));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params))?.title ?? 'Not found' };
}

async function Read({ project }: { project: WinnerCard }) {
  // the first read of a write-up fetches it from another site, so only the owner can start one
  return <ProjectStory project={project} story={(await requireUserId()) ? await getStory(project.uid) : null} />;
}

export default async function ProjectPage({ params }: Props) {
  const p = await find(params);
  if (!p) notFound();
  const Mark = p.verified === 'announcement' ? BadgeCheck : CircleHelp;
  const facts: [string, string][] = [];
  if (p.team.length) facts.push(['Team', p.team.join(', ')]);
  if (p.tags.length) facts.push(['Built with', p.tags.join(', ')]);
  if (p.award?.includes(';')) facts.push(['Everything it won', p.award.replaceAll('; ', ', ')]);
  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="on-board rounded-lg bg-board p-5 text-board-ink sm:p-8">
        <h1 className="max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{p.title}</h1>
        {p.tagline && <p className="mt-2 max-w-prose text-lg">{p.tagline}</p>}
        <p className="mt-5 font-bold text-sign">{wonLine(p)}</p>
        {p.company && <p className="text-board-muted">Organised by {p.company}</p>}
      </header>
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="min-w-0">
          <h2 className="mb-3 text-xl font-bold">About the project</h2>
          <Suspense fallback={<p role="status" className="text-muted">Loading the write-up</p>}><Read project={p} /></Suspense>
        </section>
        <aside className="space-y-8">
          <section>
            <h2 className="text-xl font-bold">Links</h2>
            <p className="mt-1 flex flex-col items-start"><ProjectLinks links={p.links} /></p>
          </section>
          {p.verified && (
            <section>
              <h2 className="text-xl font-bold">How we know</h2>
              <p className="mt-2 flex gap-2"><Mark aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${p.verified === 'announcement' ? 'text-go' : 'text-muted'}`} />{PROOF[p.verified]}</p>
            </section>
          )}
          {facts.length > 0 && (
            <dl className="space-y-4">
              {facts.map(([k, v]) => <div key={k}><dt className="font-bold">{k}</dt><dd className="break-words text-muted">{v}</dd></div>)}
            </dl>
          )}
          {p.hackathonName && <p><Link href={`/winners?${new URLSearchParams({ hackathon: p.hackathonName })}`} className="font-semibold text-link hover:underline">More winners from {p.hackathonName}</Link></p>}
        </aside>
      </div>
    </article>
  );
}
