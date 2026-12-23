import { z } from 'zod';

const items = z.array(z.string().trim().min(1).max(300)).max(40).default([]);
/** What scripts/hub-report.mjs sends after reading a project's STATUS.md. */
export const reportSchema = z
  .object({
    key: z.string().trim().min(1).max(200), name: z.string().trim().min(1).max(120), goal: z.string().trim().max(400).nullish(),
    percent: z.number().int().min(0).max(100), done: items, inProgress: items, next: items, blockers: items,
    listingUrl: z.url().max(2000).nullish(),
  })
  .strict();
export type Report = z.infer<typeof reportSchema>;
export type BuildState = 'building' | 'blocked' | 'finished';

export function stateOf(r: Pick<Report, 'percent' | 'blockers' | 'inProgress' | 'next'>): BuildState {
  if (r.blockers.length) return 'blocked';
  return r.percent === 100 || (r.percent > 0 && !r.next.length && !r.inProgress.length) ? 'finished' : 'building';
}

type Snapshot = { percent: number; state: BuildState };

/** Phone alerts only for things worth looking up for: finished, blocked, unblocked, or a quarter passed. */
export function alertFor(prev: Snapshot | null, next: Snapshot, name: string, r: Pick<Report, 'blockers' | 'done' | 'next'>): { title: string; body: string } | null {
  if (next.state !== prev?.state) {
    if (next.state === 'finished') return { title: `Finished: ${name}`, body: r.done[0] ?? 'Every step is done.' };
    if (next.state === 'blocked') return { title: `${name} needs you`, body: r.blockers[0] };
    if (prev?.state === 'blocked') return { title: `${name} is moving again`, body: r.next[0] ? `Next: ${r.next[0]}` : `${next.percent}% done` };
  }
  if (prev && Math.floor(next.percent / 25) > Math.floor(prev.percent / 25))
    return { title: `${name} is ${next.percent}% done`, body: r.done[0] ?? (r.next[0] ? `Next: ${r.next[0]}` : 'Making progress.') };
  return null;
}
