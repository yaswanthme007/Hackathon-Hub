import { expect, it } from 'vitest';
import { timeLeft } from '@/lib/time/left';

it('rounds down and picks the unit that matters', () => {
  const now = new Date('2026-12-23T00:00:00Z');
  const at = (h: number) => timeLeft(new Date(now.getTime() + h * 3_600_000), now);
  expect(at(12 * 24 + 23)).toEqual({ value: 12, unit: 'days', tone: 'calm' });
  expect(at(47.9)).toEqual({ value: 47, unit: 'hours', tone: 'soon' });
  expect(at(1.5)).toEqual({ value: 1, unit: 'hour', tone: 'stop' });
  expect(at(0.5)).toEqual({ value: 30, unit: 'minutes', tone: 'stop' });
  expect(at(0).tone).toBe('over');
  expect(timeLeft('garbage', now).tone).toBe('over');
});
