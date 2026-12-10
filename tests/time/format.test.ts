import { describe, it, expect } from 'vitest';
import { formatInTz, relativeCountdown, urgency } from '@/lib/time/format';

const NOW = new Date('2026-12-10T06:30:00.000Z'); // 12:00 IST
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(NOW.getTime() + ms);

describe('relativeCountdown', () => {
  it('shows days and hours when at least a day away', () => {
    expect(relativeCountdown(at(3 * DAY + 4 * HOUR + 59 * MIN), NOW)).toBe('3d 4h');
  });
  it('drops a zero hour part', () => {
    expect(relativeCountdown(at(2 * DAY + 30 * MIN), NOW)).toBe('2d');
  });
  it('shows hours and minutes under a day', () => {
    expect(relativeCountdown(at(5 * HOUR + 12 * MIN + 40_000), NOW)).toBe('5h 12m');
    expect(relativeCountdown(at(23 * HOUR + 59 * MIN), NOW)).toBe('23h 59m');
  });
  it('drops a zero minute part', () => {
    expect(relativeCountdown(at(5 * HOUR), NOW)).toBe('5h');
  });
  it('shows only minutes under an hour', () => {
    expect(relativeCountdown(at(45 * MIN + 30_000), NOW)).toBe('45m');
  });
  it('shows <1m in the final minute', () => {
    expect(relativeCountdown(at(30_000), NOW)).toBe('<1m');
  });
  it('switches to days exactly at 24h', () => {
    expect(relativeCountdown(at(DAY), NOW)).toBe('1d');
  });
  it('is overdue at and after the due time', () => {
    expect(relativeCountdown(NOW, NOW)).toBe('overdue');
    expect(relativeCountdown(at(-5 * MIN), NOW)).toBe('overdue');
  });
  it('accepts ISO strings', () => {
    expect(relativeCountdown(at(2 * HOUR).toISOString(), NOW)).toBe('2h');
  });
  it('returns an em dash for invalid dates', () => {
    expect(relativeCountdown('not a date', NOW)).toBe('—');
  });
});

describe('urgency', () => {
  it('is red under 24h', () => {
    expect(urgency(at(DAY - 1), NOW)).toBe('red');
    expect(urgency(at(MIN), NOW)).toBe('red');
  });
  it('is amber from exactly 24h up to under 72h', () => {
    expect(urgency(at(DAY), NOW)).toBe('amber');
    expect(urgency(at(3 * DAY - 1), NOW)).toBe('amber');
  });
  it('is none from exactly 72h', () => {
    expect(urgency(at(3 * DAY), NOW)).toBe('none');
    expect(urgency(at(30 * DAY), NOW)).toBe('none');
  });
  it('is red when overdue', () => {
    expect(urgency(NOW, NOW)).toBe('red');
    expect(urgency(at(-DAY), NOW)).toBe('red');
  });
  it('is none for invalid dates', () => {
    expect(urgency('nope', NOW)).toBe('none');
  });
});

describe('formatInTz', () => {
  it('defaults to IST', () => {
    expect(formatInTz(NOW)).toBe('10 Dec 2026, 12:00 pm');
  });
  it('honours another time zone', () => {
    expect(formatInTz(NOW, 'UTC')).toBe('10 Dec 2026, 6:30 am');
  });
  it('rolls the date over in IST', () => {
    expect(formatInTz('2026-12-10T20:00:00Z')).toBe('11 Dec 2026, 1:30 am');
  });
  it('accepts custom Intl options', () => {
    expect(formatInTz(NOW, 'Asia/Kolkata', { weekday: 'short', day: 'numeric', month: 'short' })).toBe('Thu, 10 Dec');
  });
  it('returns an em dash for invalid dates', () => {
    expect(formatInTz('garbage')).toBe('—');
  });
});
