import { z } from 'zod';

export const MILESTONE_KINDS = ['registration', 'submission', 'round', 'results', 'other'] as const;

const validTz = (s: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: s });
    return true;
  } catch {
    return false;
  }
};

const iso = z.iso.datetime({ offset: true });
const name = z.string().trim().min(1).max(120);
const tz = z.string().max(64).refine(validTz, 'invalid time zone');

export const milestoneCreateSchema = z
  .object({ kind: z.enum(MILESTONE_KINDS), name, dueAt: iso, tz: tz.optional() })
  .strict();
export type MilestoneCreate = z.infer<typeof milestoneCreateSchema>;

export const milestonePatchSchema = z
  .object({ name: name.optional(), dueAt: iso.optional(), done: z.boolean().optional() })
  .strict();
export type MilestonePatch = z.infer<typeof milestonePatchSchema>;
