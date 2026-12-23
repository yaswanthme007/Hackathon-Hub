import { describe, it, expect } from 'vitest';
import { planReminders, applyQuietHours, type PlanMilestone } from '@/lib/notify/plan';
import { DEFAULT_PREFS, type Prefs } from '@/lib/notify/types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const DUE = new Date('2026-12-20T12:30:00Z'); // 18:00 IST
const ms = (o: Partial<PlanMilestone> = {}): PlanMilestone => ({
  id: 'm1', userId: 'u1', listingId: 'l1', dueAt: DUE, kind: 'submission',
  name: 'Submission', listingTitle: 'HackX', ...o,
});
const at = (d: Date, deltaMs: number) => new Date(d.getTime() + deltaMs);
const epoch = (d: Date) => Math.floor(d.getTime() / 1000);

describe('planReminders', () => {
  it('dedupe key exact format, url and channels (push + inbox by default)', () => {
    const now = at(DUE, -3 * HOUR);
    const out = planReminders({ now, milestones: [ms()], prefs: DEFAULT_PREFS, lastTickAt: at(now, -HOUR) });
    expect(out.map((n) => n.dedupeKey).sort()).toEqual([
      `rem:u1:m1:${epoch(DUE)}:180:inbox`,
      `rem:u1:m1:${epoch(DUE)}:180:push`,
    ]);
    expect(out[0]).toMatchObject({
      userId: 'u1', listingId: 'l1', milestoneId: 'm1', type: 'reminder',
      url: '/h/l1', title: 'Submission in 3h — HackX', dueAtSnapshot: DUE,
    });
    expect(out[0].body).toContain('6:00');
    expect(out[0].body).toMatch(/pm/i);
  });

  it('offsets {4320,1440,180} produce exactly 3 keys over hourly ticks', () => {
    const keys = new Set<string>();
    let last: Date | null = at(DUE, -5 * DAY - HOUR);
    for (let t = DUE.getTime() - 5 * DAY; t <= DUE.getTime() + DAY; t += HOUR) {
      const now = new Date(t);
      for (const n of planReminders({ now, milestones: [ms()], prefs: DEFAULT_PREFS, lastTickAt: last }))
        if (n.channel === 'push') keys.add(n.dedupeKey);
      last = now;
    }
    expect([...keys].map((k) => k.split(':')[4]).sort()).toEqual(['1440', '180', '4320']);
  });

  it('registration and submission at the same moment give one reminder; different moments give two', () => {
    const now = at(DUE, -3 * HOUR);
    const run = (reg: Date) => planReminders({ now, milestones: [ms({ id: 'r', kind: 'registration', name: 'Registration closes', dueAt: reg }), ms()], prefs: { ...DEFAULT_PREFS, push: false }, lastTickAt: at(now, -HOUR) });
    expect(run(DUE).map((n) => n.title)).toEqual(['Registration and submission close in 3h — HackX']);
    expect(run(at(DUE, MIN))).toHaveLength(2);
  });

  it('titles for 3 days / 1 day / generic offsets', () => {
    const titleAt = (off: number, prefs: Prefs = DEFAULT_PREFS) => {
      const now = at(DUE, -off * MIN);
      return planReminders({ now, milestones: [ms()], prefs, lastTickAt: at(now, -HOUR) })[0].title;
    };
    expect(titleAt(4320)).toBe('Submission in 3 days — HackX');
    expect(titleAt(1440)).toBe('Submission in 1 day — HackX');
    expect(titleAt(300, { ...DEFAULT_PREFS, offsetsMin: [300] })).toBe('Submission in 5h — HackX');
  });

  it('results milestone: "results tomorrow" at due-1d and "results out" at due, 12h grace', () => {
    const r = ms({ kind: 'results', name: 'Results' });
    const plan = (now: Date, last: Date | null) =>
      planReminders({ now, milestones: [r], prefs: DEFAULT_PREFS, lastTickAt: last }).filter((n) => n.channel === 'push');
    const a = plan(at(DUE, -DAY), at(DUE, -DAY - HOUR));
    expect(a).toHaveLength(1);
    expect(a[0].title).toBe('Results tomorrow: HackX');
    expect(a[0].dedupeKey).toBe(`rem:u1:m1:${epoch(DUE)}:r-1d:push`);
    const b = plan(DUE, at(DUE, -HOUR));
    expect(b).toHaveLength(1);
    expect(b[0].title).toBe('Results out?: HackX');
    expect(b[0].dedupeKey).toBe(`rem:u1:m1:${epoch(DUE)}:r-0:push`);
    // tick down across due: still sent within 12h grace, never after
    expect(plan(at(DUE, 11 * HOUR), at(DUE, -2 * DAY)).map((n) => n.title)).toEqual(['Results out?: HackX']);
    expect(plan(at(DUE, 13 * HOUR), at(DUE, -2 * DAY))).toHaveLength(0);
    // results kind ignores the user's offsets
    expect(plan(at(DUE, -3 * DAY), at(DUE, -3 * DAY - HOUR))).toHaveLength(0);
  });

  it('Review Focus 2: tick down 6h → only the tightest window per milestone, no burst', () => {
    const prefs = { ...DEFAULT_PREFS, offsetsMin: [300, 180, 60] };
    const now = at(DUE, -30 * MIN); // fires at now-4.5h, now-2.5h, now+0.5h... all missed/near
    const out = planReminders({ now, milestones: [ms()], prefs, lastTickAt: at(now, -6 * HOUR) });
    expect(out.filter((n) => n.channel === 'push').map((n) => n.dedupeKey.split(':')[4])).toEqual(['60']);
    // without downtime the same instant only queues what is in [now-60m, now+60m]
    const normal = planReminders({ now, milestones: [ms()], prefs, lastTickAt: at(now, -HOUR) });
    expect(normal.filter((n) => n.channel === 'push').map((n) => n.dedupeKey.split(':')[4])).toEqual(['60']);
  });

  it('Review Focus 2: first ever tick (lastTickAt null) with old milestone → one reminder, not 3', () => {
    const now = at(DUE, -100 * MIN);
    const out = planReminders({ now, milestones: [ms(), ms({ id: 'm2', dueAt: at(now, 10 * DAY) })], prefs: DEFAULT_PREFS, lastTickAt: null });
    const push = out.filter((n) => n.channel === 'push');
    expect(push.map((n) => n.dedupeKey.split(':')[2] + ':' + n.dedupeKey.split(':')[4])).toEqual(['m1:180']);
    expect(push[0].title).toBe('Submission in 2h — HackX'); // late catch-up states real lead time
  });

  it('Review Focus 1: moved deadline yields a fresh epoch key; past milestones yield nothing', () => {
    const now = at(DUE, -3 * HOUR);
    const before = planReminders({ now, milestones: [ms()], prefs: DEFAULT_PREFS, lastTickAt: at(now, -HOUR) });
    const moved = at(DUE, 30 * MIN);
    const after = planReminders({ now: at(moved, -3 * HOUR), milestones: [ms({ dueAt: moved })], prefs: DEFAULT_PREFS, lastTickAt: now });
    expect(after[0].dedupeKey).not.toBe(before[0].dedupeKey);
    expect(after[0].dedupeKey).toContain(`:${epoch(moved)}:180:`);
    expect(after[0].dueAtSnapshot).toEqual(moved);
    expect(planReminders({ now: at(DUE, MIN), milestones: [ms()], prefs: DEFAULT_PREFS, lastTickAt: null })).toHaveLength(0);
  });

  it('email channel only when enabled and mode important (tightest offset + results)', () => {
    const prefs: Prefs = { ...DEFAULT_PREFS, email: true, push: false };
    const ch = (off: number, p: Prefs = prefs) => {
      const now = at(DUE, -off * MIN);
      return planReminders({ now, milestones: [ms()], prefs: p, lastTickAt: at(now, -HOUR) }).map((n) => n.channel).sort();
    };
    expect(ch(180)).toEqual(['email', 'inbox']);
    expect(ch(1440)).toEqual(['inbox']);
    expect(ch(180, { ...prefs, emailMode: 'digest' })).toEqual(['inbox']);
  });

  it('Review Focus 3: push in quiet hours (22:00–07:00 IST) deferred to 07:00 IST; inbox not deferred', () => {
    const prefs: Prefs = { ...DEFAULT_PREFS, quietStart: 22 * 60, quietEnd: 7 * 60, offsetsMin: [60] };
    const due = new Date('2026-12-20T18:00:00Z'); // 23:30 IST → fire 22:30 IST
    const now = at(due, -HOUR);
    const out = planReminders({ now, milestones: [ms({ dueAt: due })], prefs, lastTickAt: at(now, -HOUR) });
    const push = out.find((n) => n.channel === 'push')!;
    expect(push.sendAfter.toISOString()).toBe('2026-12-21T01:30:00.000Z'); // 07:00 IST next day
    const inbox = out.find((n) => n.channel === 'inbox')!;
    expect(inbox.sendAfter.getTime()).toBeLessThan(push.sendAfter.getTime());
  });
});

describe('applyQuietHours', () => {
  const p = (s: number | null, e: number | null): Prefs => ({ ...DEFAULT_PREFS, quietStart: s, quietEnd: e });
  const wrap = p(22 * 60, 7 * 60);
  it('23:00 IST → 07:00 IST next day', () => {
    expect(applyQuietHours(new Date('2026-12-20T17:30:00Z'), wrap).toISOString()).toBe('2026-12-21T01:30:00.000Z');
  });
  it('06:15:30 IST (after midnight) → 07:00 IST same day', () => {
    expect(applyQuietHours(new Date('2026-12-20T00:45:30Z'), wrap).toISOString()).toBe('2026-12-20T01:30:00.000Z');
  });
  it('boundaries: 22:00 deferred, 07:00 and 12:00 unchanged', () => {
    expect(applyQuietHours(new Date('2026-12-20T16:30:00Z'), wrap).toISOString()).toBe('2026-12-21T01:30:00.000Z');
    expect(applyQuietHours(new Date('2026-12-20T01:30:00Z'), wrap).toISOString()).toBe('2026-12-20T01:30:00.000Z');
    expect(applyQuietHours(new Date('2026-12-20T06:30:00Z'), wrap).toISOString()).toBe('2026-12-20T06:30:00.000Z');
  });
  it('non-wrapping span and null/equal quiet hours', () => {
    const day = p(13 * 60, 14 * 60); // 13:00–14:00 IST
    expect(applyQuietHours(new Date('2026-12-20T07:45:00Z'), day).toISOString()).toBe('2026-12-20T08:30:00.000Z');
    const d = new Date('2026-12-20T17:30:00Z');
    expect(applyQuietHours(d, p(null, null))).toEqual(d);
    expect(applyQuietHours(d, p(600, 600))).toEqual(d);
  });
});
