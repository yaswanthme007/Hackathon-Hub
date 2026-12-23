import type { Listing, NewMilestone } from '@/lib/db/schema';

export type MilestoneSource = Pick<Listing, 'id' | 'registrationDeadline' | 'endsAt'> & {
  timezone?: string | null;
  kind?: Listing['kind'];
  startsAt?: Date | null;
  opensExpectedAt?: Date | null;
};

/**
 * Shared (scraped) milestones derived from listing dates. Null source dates yield nothing.
 * No `res` milestone: listings store only a winners_announced flag, never a results date.
 */
export function deriveMilestones(l: MilestoneSource): NewMilestone[] {
  const tz = l.timezone ?? 'Asia/Kolkata';
  const mk = (kind: NewMilestone['kind'], name: string, key: string, dueAt: Date, isEstimated = false): NewMilestone => ({
    listingId: l.id, userId: null, kind, name, dueAt, tz, isEstimated, origin: 'scraped', externalKey: key,
  });
  const out: NewMilestone[] = [];
  if (l.kind === 'event') {
    if (l.startsAt) out.push(mk('other', 'Event starts', 'start', l.startsAt));
    return out;
  }
  if (l.opensExpectedAt) out.push(mk('other', 'Usually opens around now', 'opens', l.opensExpectedAt, true));
  if (l.registrationDeadline) out.push(mk('registration', 'Registration closes', 'reg', l.registrationDeadline));
  if (l.endsAt) out.push(mk('submission', 'Submission deadline', 'sub', l.endsAt));
  return out;
}
