const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export type Left = { value: number; unit: string; tone: 'over' | 'stop' | 'soon' | 'calm' };

/** One number and one unit, rounded down so it never promises more time than there is. */
export function timeLeft(due: Date | string, now: Date): Left {
  const ms = new Date(due).getTime() - now.getTime();
  if (!(ms > 0)) return { value: 0, unit: 'minutes', tone: 'over' };
  const tone = ms < DAY ? 'stop' : ms < 3 * DAY ? 'soon' : 'calm';
  const [size, unit] = ms >= 2 * DAY ? [DAY, 'day'] : ms >= HOUR ? [HOUR, 'hour'] : [MIN, 'minute'];
  const value = Math.floor(ms / (size as number));
  return { value, unit: value === 1 ? (unit as string) : `${unit}s`, tone };
}
