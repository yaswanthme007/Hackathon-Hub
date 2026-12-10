/**
 * Display helpers for dates. Dates are stored in UTC and shown in the
 * owner's time zone (prefs.tz, default Asia/Kolkata). Pure functions: pass
 * `now` explicitly so callers (and tests) stay deterministic.
 */

export type Urgency = 'red' | 'amber' | 'none';

export const DEFAULT_TZ = 'Asia/Kolkata';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DEFAULT_FORMAT: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
};

function toDate(d: Date | string): Date | null {
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "10 Dec 2026, 12:00 pm" in `tz` (IST by default). Invalid input → "—". */
export function formatInTz(
  d: Date | string,
  tz: string = DEFAULT_TZ,
  opts: Intl.DateTimeFormatOptions = DEFAULT_FORMAT,
): string {
  const date = toDate(d);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: tz }).format(date);
}

/**
 * Compact time left until `due`: "3d 4h", "2d", "5h 12m", "45m", "<1m".
 * Units are floored and a zero second unit is dropped. At or past `due` →
 * "overdue". Invalid input → "—".
 */
export function relativeCountdown(due: Date | string, now: Date = new Date()): string {
  const date = toDate(due);
  if (!date) return '—';
  const ms = date.getTime() - now.getTime();
  if (ms <= 0) return 'overdue';

  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return '<1m';
}

/** red: overdue or < 24 h left · amber: < 72 h · none otherwise (and for invalid input). */
export function urgency(due: Date | string, now: Date = new Date()): Urgency {
  const date = toDate(due);
  if (!date) return 'none';
  const ms = date.getTime() - now.getTime();
  if (ms < DAY) return 'red';
  if (ms < 3 * DAY) return 'amber';
  return 'none';
}
