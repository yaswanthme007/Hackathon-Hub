import { z } from 'zod';

export const STAGES = ['saved', 'applied', 'shortlisted', 'accepted', 'rejected'] as const;
export const stageSchema = z.enum(STAGES);

const httpUrl = z
  .string()
  .max(2000)
  .refine((s) => {
    try {
      const p = new URL(s).protocol;
      return p === 'http:' || p === 'https:';
    } catch {
      return false;
    }
  }, 'must be an http(s) URL');

export const chatLinkSchema = z.object({
  id: z.string().min(1).max(100),
  url: httpUrl,
  label: z.string().max(80),
  platform: z.enum(['chatgpt', 'claude', 'other']),
});
export type ChatLink = z.infer<typeof chatLinkSchema>;
export const chatLinksSchema = z.array(chatLinkSchema).max(20);

export const pipelinePatchSchema = z
  .object({
    stage: stageSchema.optional(),
    notes: z.string().max(5000).nullable().optional(),
    chatLinks: chatLinksSchema.optional(),
    muted: z.boolean().optional(),
  })
  .strict();
export type PipelinePatch = z.infer<typeof pipelinePatchSchema>;

export const setStageBodySchema = z.object({ listingId: z.string(), stage: stageSchema });
export const removeBodySchema = z.object({ listingId: z.string() });

const iso = z.iso.datetime({ offset: true });

const manualFields = {
  title: z.string().trim().min(1).max(200),
  url: httpUrl.optional(),
  organizer: z.string().max(200).nullable().optional(),
  prizeText: z.string().max(200).nullable().optional(),
  mode: z.enum(['online', 'offline', 'hybrid']).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  description: z.string().max(2000).nullable().optional(),
  registrationDeadline: iso.nullable().optional(),
  startsAt: iso.nullable().optional(),
  endsAt: iso.nullable().optional(),
};

export const manualListingInputSchema = z
  .object({ ...manualFields, stage: stageSchema.default('applied') })
  .strict();
export type ManualListingInput = z.input<typeof manualListingInputSchema>;

export const manualListingPatchSchema = z.object(manualFields).partial().strict();
export type ManualListingPatch = z.infer<typeof manualListingPatchSchema>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);
