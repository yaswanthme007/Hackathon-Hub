import { describe, it, expect } from 'vitest';
import { deriveMilestones } from '@/lib/milestones/derive';

const base = { id: 'l1', registrationDeadline: null, endsAt: null } as const;

describe('deriveMilestones', () => {
  it('returns none for null dates', () => {
    expect(deriveMilestones(base)).toEqual([]);
  });
  it('derives registration and submission', () => {
    const r = new Date('2030-01-01T00:00:00Z');
    const e = new Date('2030-01-05T00:00:00Z');
    const m = deriveMilestones({ ...base, registrationDeadline: r, endsAt: e, timezone: 'UTC' });
    expect(m).toHaveLength(2);
    expect(m[0]).toMatchObject({ kind: 'registration', name: 'Registration closes', externalKey: 'reg', dueAt: r, tz: 'UTC', origin: 'scraped', userId: null, isEstimated: false, listingId: 'l1' });
    expect(m[1]).toMatchObject({ kind: 'submission', name: 'Submission deadline', externalKey: 'sub', dueAt: e, tz: 'UTC' });
  });
  it('defaults tz to Asia/Kolkata', () => {
    expect(deriveMilestones({ ...base, endsAt: new Date() })[0].tz).toBe('Asia/Kolkata');
  });
});
