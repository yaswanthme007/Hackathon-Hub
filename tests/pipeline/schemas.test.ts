import { describe, it, expect } from 'vitest';
import { chatLinksSchema, pipelinePatchSchema, manualListingInputSchema, setStageBodySchema } from '@/lib/pipeline/schemas';

const link = (url: string, i = 0) => ({ id: `l${i}`, url, label: 'x', platform: 'claude' as const });

describe('pipeline schemas', () => {
  it('rejects javascript: chat link', () => {
    expect(chatLinksSchema.safeParse([link('javascript:alert(1)')]).success).toBe(false);
    expect(chatLinksSchema.safeParse([link('https://claude.ai/chat/1')]).success).toBe(true);
  });
  it('rejects 21 chat links', () => {
    const many = Array.from({ length: 21 }, (_, i) => link('https://a.com', i));
    expect(chatLinksSchema.safeParse(many).success).toBe(false);
    expect(pipelinePatchSchema.safeParse({ chatLinks: many }).success).toBe(false);
  });
  it('rejects unknown stage', () => {
    expect(setStageBodySchema.safeParse({ listingId: 'x', stage: 'bogus' }).success).toBe(false);
    expect(pipelinePatchSchema.safeParse({ stage: 'bogus' }).success).toBe(false);
  });
  it('manual listing defaults stage and validates fields', () => {
    expect(manualListingInputSchema.parse({ title: 'T' }).stage).toBe('applied');
    expect(manualListingInputSchema.safeParse({ title: '' }).success).toBe(false);
    expect(manualListingInputSchema.safeParse({ title: 'T', url: 'ftp://x' }).success).toBe(false);
    expect(manualListingInputSchema.safeParse({ title: 'T', endsAt: 'nope' }).success).toBe(false);
    expect(manualListingInputSchema.safeParse({ title: 'T', tags: Array(21).fill('a') }).success).toBe(false);
  });
});
