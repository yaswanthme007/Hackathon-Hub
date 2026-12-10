'use client';

import { ArrowRight, Bell, RefreshCw, Search, Trophy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Page, PageHeader } from '@/components/shell/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/Card';
import { Countdown } from '@/components/ui/Countdown';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SkeletonCard, SkeletonText } from '@/components/ui/Skeleton';
import { Tabs } from '@/components/ui/Tabs';
import { SampleListingCard, type SampleListing } from './SampleListingCard';

const HOUR = 3_600_000;

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-t border-border py-10 first:border-t-0 first:pt-0" aria-labelledby={`s-${title}`}>
      <h2 id={`s-${title}`} className="text-sm font-semibold text-fg">
        {title}
      </h2>
      {description && <p className="mt-1 text-[13px] text-fg-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

const SWATCHES = [
  ['canvas', 'bg-canvas'],
  ['surface', 'bg-surface'],
  ['surface-2', 'bg-surface-2'],
  ['elevated', 'bg-elevated'],
  ['border', 'bg-border'],
  ['accent', 'bg-accent'],
  ['danger', 'bg-danger'],
  ['warning', 'bg-warning'],
  ['success', 'bg-success'],
] as const;

function sampleListings(now: number): SampleListing[] {
  const iso = (h: number) => new Date(now + h * HOUR).toISOString();
  return [
    {
      title: 'Build with Gemini: Agents Challenge',
      organizer: 'Google DeepMind',
      source: 'Devpost',
      mode: 'online',
      prize: '$50,000',
      participants: 3412,
      tags: ['AI/ML', 'Agents', 'Open ended'],
      milestone: { label: 'Submissions close', due: iso(53) },
      url: 'https://devpost.com',
    },
    {
      title: 'Smart India Hackathon — Internal Round',
      organizer: 'IIT Bombay',
      source: 'Unstop',
      mode: 'in-person',
      location: 'Mumbai',
      prize: '₹1,00,000',
      participants: 860,
      tags: ['GovTech', 'Hardware'],
      milestone: { label: 'Registration closes', due: iso(9.5) },
      url: 'https://unstop.com',
    },
    {
      title: 'ETHIndia 2026',
      organizer: 'Devfolio',
      source: 'Devfolio',
      mode: 'hybrid',
      prize: '$40,000',
      tags: ['Web3', 'Ethereum', 'ZK'],
      milestone: { label: 'Results', due: iso(24 * 12 + 4) },
      url: 'https://devfolio.co',
    },
  ];
}

export function Showcase({ nowMs: now }: { nowMs: number }) {
  const [tab, setTab] = useState('all');
  const listings = sampleListings(now);
  const at = (h: number) => new Date(now + h * HOUR).toISOString();

  return (
    <Page className="max-w-5xl">
      <PageHeader
        title="UI kit"
        description="HackathonHub v2 design system — dev only (404 in production)."
        actions={<Badge variant="accent" dot>Dark · zinc · violet</Badge>}
      />

      <Section title="Listing card" description="Sample hackathon card: countdown to the next milestone, badges, Track toggle.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SampleListingCard listing={listings[0]} />
          <SampleListingCard listing={listings[1]} initiallyTracked />
          <SampleListingCard listing={listings[2]} />
        </div>
      </Section>

      <Section title="Countdown" description="Red under 24 h or overdue, amber under 72 h, neutral otherwise. Ticks every 60 s.">
        <div className="flex flex-wrap items-center gap-3">
          <Countdown due={at(24 * 9 + 6)} label="Starts" />
          <Countdown due={at(51)} label="Submissions close" />
          <Countdown due={at(5.2)} label="Registration closes" />
          <Countdown due={at(0.75)} />
          <Countdown due={at(-3)} label="Submission" />
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button leftIcon={<Trophy />}>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" variant="secondary" rightIcon={<ArrowRight />}>
            Small
          </Button>
          <Button size="lg">Large</Button>
          <Button size="icon" variant="secondary" aria-label="Notifications">
            <Bell />
          </Button>
        </div>
      </Section>

      <Section title="Badges">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Devpost</Badge>
          <Badge variant="outline">Online</Badge>
          <Badge variant="accent" dot>
            Registered
          </Badge>
          <Badge variant="success" dot>
            Submitted
          </Badge>
          <Badge variant="warning" dot>
            Closes in 2 days
          </Badge>
          <Badge variant="danger" dot>
            Deadline moved
          </Badge>
        </div>
      </Section>

      <Section title="Form controls">
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <Input label="Search hackathons" placeholder="AI, Web3, Bengaluru…" leftIcon={<Search />} />
          <Select
            label="Source"
            defaultValue="all"
            options={[
              { value: 'all', label: 'All sources' },
              { value: 'devpost', label: 'Devpost' },
              { value: 'devfolio', label: 'Devfolio' },
              { value: 'hackerearth', label: 'HackerEarth' },
            ]}
          />
          <Input label="Team name" hint="Shown on your tracker card." placeholder="Null Pointers" />
          <Input label="Submission URL" defaultValue="not-a-url" error="Enter a full URL starting with https://" />
        </div>
      </Section>

      <Section title="Tabs">
        <Tabs
          label="Tracker stages"
          value={tab}
          onValueChange={setTab}
          items={[
            { id: 'all', label: 'All', count: 12, content: <p className="text-sm text-fg-muted">Every tracked hackathon.</p> },
            { id: 'registered', label: 'Registered', count: 5, content: <p className="text-sm text-fg-muted">Registered, not yet submitted.</p> },
            { id: 'submitted', label: 'Submitted', count: 4, content: <p className="text-sm text-fg-muted">Waiting for results.</p> },
            { id: 'results', label: 'Results', count: 3, content: <p className="text-sm text-fg-muted">Results are out.</p> },
          ]}
        />
      </Section>

      <Section title="Card">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Similar past winners</CardTitle>
            <CardDescription>Projects that won hackathons with overlapping themes.</CardDescription>
          </CardHeader>
          <CardBody>
            <SkeletonText lines={3} />
          </CardBody>
          <CardFooter className="justify-end">
            <Button size="sm" variant="ghost">
              View all
            </Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="Loading, empty and error states" description="Every list ships all three.">
        <div className="grid gap-4 lg:grid-cols-3">
          <SkeletonCard />
          <EmptyState
            title="No hackathons match"
            description="Try removing a filter or searching a broader term."
            action={<Button size="sm" variant="secondary">Clear filters</Button>}
          />
          <EmptyState
            tone="error"
            title="Couldn't load hackathons"
            description="The listings service didn't respond."
            action={
              <Button size="sm" variant="secondary" leftIcon={<RefreshCw />}>
                Retry
              </Button>
            }
          />
        </div>
      </Section>

      <Section title="Tokens" description="CSS variables in app/globals.css, mapped to Tailwind (bg-surface, text-fg-muted, rounded-card …).">
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
          {SWATCHES.map(([name, cls]) => (
            <li key={name} className="flex flex-col gap-1.5">
              <span className={`h-12 rounded-control ring-1 ring-inset ring-white/10 ${cls}`} aria-hidden="true" />
              <span className="text-xs text-fg-muted">{name}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-1">
          <p className="text-2xl font-semibold tracking-tight text-fg">Geist — page title 24/600</p>
          <p className="text-[15px] font-semibold text-fg">Card title 15/600</p>
          <p className="text-sm text-fg">Body 14/400 — the base size.</p>
          <p className="text-sm text-fg-muted">Muted 14 — secondary text.</p>
          <p className="text-xs text-fg-subtle">Subtle 12 — metadata, timestamps.</p>
          <p className="tabular font-mono text-sm text-fg-muted">Geist Mono 0123456789</p>
        </div>
      </Section>
    </Page>
  );
}
