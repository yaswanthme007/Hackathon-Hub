// Pure reminder planner (nofi rules ported to the server). No I/O.
//
// Window rule (W = 60 min, GAP = 2 h):
//   fire(o)  = due_at − o              (results: r-1d → due − 24 h, r-0 → due)
//   gapped   = lastTickAt == null || now − lastTickAt > GAP
//   lo       = gapped ? (lastTickAt ?? −∞) : now − W
//   hi       = now + W
//   candidate iff lo ≤ fire(o) ≤ hi AND alive(o)
//     alive: non-results & r-1d → now < due;  r-0 → now ≤ due + 12 h (results grace)
//   gapped → keep only the candidate with the smallest offset (tightest window), so a
//   resumed tick never bursts several stale reminders for one milestone.
// send_after = fire − 30 min (the hourly tick nearest to fire sends it), then quiet hours
// (push/email only; the inbox is silent so it is never deferred).

import type { Channel, Prefs } from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;
export const WINDOW_MS = 60 * MIN;
export const GAP_MS = 2 * HOUR;
export const RESULTS_GRACE_MS = 12 * HOUR;
export const SEND_LEAD_MS = 30 * MIN;

export type MilestoneKind = 'registration' | 'submission' | 'round' | 'results' | 'other';

export type PlanMilestone = {
  id: string;
  userId: string;
  listingId: string;
  dueAt: Date;
  kind: MilestoneKind;
  name: string;
  listingTitle: string;
};

export type PlannedNotif = {
  userId: string;
  listingId: string;
  milestoneId: string;
  type: 'reminder';
  channel: Channel;
  dedupeKey: string;
  title: string;
  body: string;
  url: string;
  sendAfter: Date;
  dueAtSnapshot: Date;
};

type Slot = { key: string; offsetMin: number; fire: Date; alive: boolean };

export function reminderKey(userId: string, milestoneId: string, dueAt: Date, offset: string, channel: Channel): string {
  return `rem:${userId}:${milestoneId}:${Math.floor(dueAt.getTime() / 1000)}:${offset}:${channel}`;
}

function safeTz(tz: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'Asia/Kolkata';
  }
}

export function formatDue(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: safeTz(tz), weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short',
  }).format(d);
}

function leadLabel(min: number): string {
  if (min >= 1440) {
    const d = Math.round(min / 1440);
    return `in ${d} day${d === 1 ? '' : 's'}`;
  }
  if (min >= 60) return `in ${Math.round(min / 60)}h`;
  return `in ${Math.max(1, Math.round(min))}m`;
}

function slots(m: PlanMilestone, prefs: Prefs, now: Date): Slot[] {
  const due = m.dueAt.getTime();
  const t = now.getTime();
  if (m.kind === 'results') {
    return [
      { key: 'r-1d', offsetMin: 1440, fire: new Date(due - 1440 * MIN), alive: t < due },
      { key: 'r-0', offsetMin: 0, fire: new Date(due), alive: t <= due + RESULTS_GRACE_MS },
    ];
  }
  const offsets = [...new Set(prefs.offsetsMin.filter((o) => Number.isFinite(o) && o > 0))];
  return offsets.map((o) => ({ key: String(o), offsetMin: o, fire: new Date(due - o * MIN), alive: t < due }));
}

/** Many sites close registration and submission at the same moment. That is one reminder, not two. */
function mergeSameMoment(ms: PlanMilestone[]): PlanMilestone[] {
  const key = (m: PlanMilestone) => `${m.userId}|${m.listingId}|${m.dueAt.getTime()}`;
  const registration = new Set(ms.filter((m) => m.kind === 'registration').map(key));
  const submission = new Set(ms.filter((m) => m.kind === 'submission').map(key));
  return ms.flatMap((m) => {
    if (m.kind === 'registration' && submission.has(key(m))) return [];
    return m.kind === 'submission' && registration.has(key(m)) ? [{ ...m, name: 'Registration and submission close' }] : [m];
  });
}

export function planReminders(input: {
  now: Date;
  milestones: PlanMilestone[];
  prefs: Prefs;
  lastTickAt: Date | null;
}): PlannedNotif[] {
  const { now, milestones, prefs, lastTickAt } = input;
  const t = now.getTime();
  const gapped = lastTickAt == null || t - lastTickAt.getTime() > GAP_MS;
  const lo = gapped ? (lastTickAt ? lastTickAt.getTime() : -Infinity) : t - WINDOW_MS;
  const hi = t + WINDOW_MS;
  const minOffset = Math.min(...prefs.offsetsMin.filter((o) => o > 0));
  const tz = safeTz(prefs.tz);
  const out: PlannedNotif[] = [];

  for (const m of mergeSameMoment(milestones)) {
    let chosen = slots(m, prefs, now).filter((s) => s.alive && s.fire.getTime() >= lo && s.fire.getTime() <= hi);
    if (gapped && chosen.length > 1) chosen = [chosen.reduce((a, b) => (b.offsetMin < a.offsetMin ? b : a))];

    for (const s of chosen) {
      const isResults = m.kind === 'results';
      const onTime = s.fire.getTime() >= t - WINDOW_MS;
      const title = isResults
        ? s.key === 'r-1d' ? `Results tomorrow: ${m.listingTitle}` : `Results out?: ${m.listingTitle}`
        : `${m.name} ${leadLabel(onTime ? s.offsetMin : (m.dueAt.getTime() - t) / MIN)} — ${m.listingTitle}`;
      const when = formatDue(m.dueAt, tz);
      const body = isResults
        ? `Results for ${m.listingTitle} expected ${when}`
        : `${m.name} for ${m.listingTitle} is due ${when}`;

      const channels: Channel[] = [];
      if (prefs.push) channels.push('push');
      if (prefs.email && prefs.emailMode === 'important' && (isResults || s.offsetMin === minOffset)) channels.push('email');
      channels.push('inbox');

      const base = new Date(s.fire.getTime() - SEND_LEAD_MS);
      for (const channel of channels) {
        out.push({
          userId: m.userId,
          listingId: m.listingId,
          milestoneId: m.id,
          type: 'reminder',
          channel,
          dedupeKey: reminderKey(m.userId, m.id, m.dueAt, s.key, channel),
          title,
          body,
          url: `/h/${m.listingId}`,
          sendAfter: channel === 'inbox' ? base : applyQuietHours(base, prefs),
          dueAtSnapshot: m.dueAt,
        });
      }
    }
  }
  return out;
}

/** Minutes (fractional) since local midnight in tz. */
function localMinuteOfDay(d: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(d);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return (get('hour') % 24) * 60 + get('minute') + get('second') / 60 + d.getUTCMilliseconds() / MIN;
}

/**
 * If sendAfter falls in [quietStart, quietEnd) (minutes of day in prefs.tz, may wrap
 * midnight), defer it to the next quietEnd. Null or equal bounds = no quiet hours.
 */
export function applyQuietHours(sendAfter: Date, prefs: Pick<Prefs, 'tz' | 'quietStart' | 'quietEnd'>): Date {
  const { quietStart: s, quietEnd: e } = prefs;
  if (s == null || e == null || s === e) return sendAfter;
  const m = localMinuteOfDay(sendAfter, safeTz(prefs.tz));
  const inQuiet = s < e ? m >= s && m < e : m >= s || m < e;
  if (!inQuiet) return sendAfter;
  const delta = (((e - m) % 1440) + 1440) % 1440;
  return new Date(sendAfter.getTime() + Math.round(delta * MIN));
}
