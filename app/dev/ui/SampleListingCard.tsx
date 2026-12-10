'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Check, ExternalLink, Globe, MapPin, Plus, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Countdown } from '@/components/ui/Countdown';
import { DEFAULT_TZ, formatInTz } from '@/lib/time/format';

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true };

export interface SampleListing {
  title: string;
  organizer: string;
  source: string;
  mode: 'online' | 'in-person' | 'hybrid';
  location?: string;
  prize?: string;
  participants?: number;
  tags: string[];
  milestone: { label: string; due: string };
  url: string;
}

/**
 * Reference listing card for the design checkpoint. C2 builds the real
 * ListingCard from this pattern: meta row → title → organizer → tags →
 * footer with next-milestone countdown + Track action.
 */
export function SampleListingCard({ listing, initiallyTracked = false }: { listing: SampleListing; initiallyTracked?: boolean }) {
  const [tracked, setTracked] = useState(initiallyTracked);
  const ModeIcon = listing.mode === 'online' ? Globe : MapPin;
  const modeLabel = listing.mode === 'online' ? 'Online' : listing.mode === 'hybrid' ? 'Hybrid' : listing.location ?? 'In person';

  return (
    <Card as="article" interactive className="flex flex-col">
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2">
          <Badge>{listing.source}</Badge>
          <Badge variant="outline">
            <ModeIcon aria-hidden="true" />
            {modeLabel}
          </Badge>
          {listing.prize && (
            <span className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-fg">
              <Trophy className="size-3.5 text-fg-subtle" aria-hidden="true" />
              <span className="sr-only">Prize pool</span>
              {listing.prize}
            </span>
          )}
        </div>

        <h3 className="mt-4 text-base font-semibold leading-snug tracking-tight text-fg">
          <a href={listing.url} className="rounded-sm hover:underline hover:decoration-fg-subtle hover:underline-offset-4">
            {listing.title}
          </a>
        </h3>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-fg-muted">
          {listing.organizer}
          {listing.participants !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <Users className="size-3.5" aria-hidden="true" />
              <span className="tabular">{listing.participants.toLocaleString('en-IN')}</span>
              <span className="sr-only">participants</span>
            </>
          )}
        </p>

        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Tags">
          {listing.tags.map((t) => (
            <li key={t}>
              <Badge variant="outline" className="h-5 px-1.5 text-[11px]">
                {t}
              </Badge>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-center gap-3 border-t border-border px-5 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-fg-muted">
            {listing.milestone.label}
            <span className="text-fg-subtle"> · {formatInTz(listing.milestone.due, DEFAULT_TZ, SHORT_DATE)}</span>
          </p>
          <Countdown due={listing.milestone.due} className="mt-1.5" />
        </div>
        <Button
          size="sm"
          variant={tracked ? 'secondary' : 'primary'}
          aria-pressed={tracked}
          onClick={() => setTracked((t) => !t)}
          className={tracked ? 'text-accent-text' : undefined}
          leftIcon={
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={tracked ? 'on' : 'off'}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.12 }}
                className="flex"
              >
                {tracked ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          }
        >
          {tracked ? 'Tracking' : 'Track'}
        </Button>
        <a
          href={listing.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${listing.title} on ${listing.source} (new tab)`}
          className="flex size-8 items-center justify-center rounded-control text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </div>
    </Card>
  );
}
