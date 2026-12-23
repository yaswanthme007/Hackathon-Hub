import { describe, it, expect } from 'vitest';
import { alertFor, reportSchema, stateOf } from '@/lib/builds/status';
import { parseStatus } from '@/scripts/hub-report.mjs';

const md = `# My Bot
## Goal  — one line
Win the thing.
## Done
- 2026-12-01: **Login** works with \`auth\`
  - nested detail
- Database ready
## In progress
- none
## Next
1. Build the [demo](https://x.y)
## Blockers
- none
Hackathon: https://devpost.com/x
`;

describe('parseStatus', () => {
  it('reads sections, skips "none" and nested bullets, and counts percent', () => {
    const r = parseStatus(md, '/work/bot');
    expect(r).toMatchObject({ name: 'My Bot', goal: 'Win the thing.', done: ['Login works with auth', 'Database ready'], inProgress: [], next: ['Build the demo'], blockers: [], percent: 67, listingUrl: 'https://devpost.com/x' });
    expect(reportSchema.safeParse(r).success).toBe(true);
    expect(r.key).not.toContain('work'); // folder path stays on this PC
  });
  it('an explicit progress line wins, and an empty file is 0%', () => {
    expect(parseStatus('Progress: 40%\n' + md, '/a').percent).toBe(40);
    const e = parseStatus('', '/a/proj');
    expect(e).toMatchObject({ name: 'proj', percent: 0 });
    expect(reportSchema.safeParse(e).success).toBe(true);
  });
});

describe('state and alerts', () => {
  const r = { percent: 50, blockers: [] as string[], inProgress: ['a'], next: ['b'], done: ['d'] };
  it('blocked beats finished', () => {
    expect(stateOf({ ...r, percent: 100, blockers: ['key'] })).toBe('blocked');
    expect(stateOf({ ...r, percent: 100 })).toBe('finished');
    expect(stateOf({ ...r, percent: 0, inProgress: [], next: [] })).toBe('building');
  });
  it('alerts on finished, blocked, unblocked and each quarter only', () => {
    const b = (percent: number, state: 'building' | 'blocked' | 'finished' = 'building') => ({ percent, state });
    expect(alertFor(null, b(10), 'P', r)).toBeNull();
    expect(alertFor(b(26), b(40), 'P', r)).toBeNull();
    expect(alertFor(b(40), b(55), 'P', r)?.title).toBe('P is 55% done');
    expect(alertFor(b(90), b(100, 'finished'), 'P', r)?.title).toBe('Finished: P');
    expect(alertFor(b(50), b(50, 'blocked'), 'P', { ...r, blockers: ['Need key'] })).toEqual({ title: 'P needs you', body: 'Need key' });
    expect(alertFor(b(50, 'blocked'), b(50), 'P', r)?.title).toBe('P is moving again');
    expect(alertFor(b(100, 'finished'), b(80), 'P', r)).toBeNull();
  });
});
