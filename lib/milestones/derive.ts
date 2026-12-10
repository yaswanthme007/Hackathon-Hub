import type { Listing, NewMilestone } from '@/lib/db/schema';

export type MilestoneSource = Pick<Listing, 'id' | 'registrationDeadline' | 'endsAt'> & {
  timezone?: string | null;
};

/**
 * Shared (scraped) milestones derived from listing dates. Null source dates yield nothing.
 * No `res` milestone: listings store only a winners_announced flag, never a results date.
 */
export function deriveMilestones(l: MilestoneSource): NewMilestone[] {
  const tz = l.timezone ?? 'Asia/Kolkata';
  const mk = (kind: NewMilestone['kind'], name: string, key: string, dueAt: Date): NewMilestone => ({
    listingId: l.id, userId: null, kind, name, dueAt, tz, isEstimated: false, origin: 'scraped', externalKey: key,
  });
  const out: NewMilestone[] = [];
  if (l.registrationDeadline) out.push(mk('registration', 'Registration closes', 'reg', l.registrationDeadline));
  if (l.endsAt) out.push(mk('submission', 'Submission deadline', 'sub', l.endsAt));
  return out;
}
