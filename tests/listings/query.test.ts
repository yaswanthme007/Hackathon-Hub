import { describe, it, expect } from 'vitest';
import { listListingsQuerySchema } from '@/lib/listings/query';

describe('listListingsQuerySchema', () => {
  it('applies defaults', () => {
    expect(listListingsQuerySchema.parse({})).toEqual({
      mode: 'all', sort: 'value', show: 'worth', deadline: 'all', page: 1, kind: 'hackathon',
    });
  });
  it('trims search and coerces page', () => {
    const q = listListingsQuerySchema.parse({ search: '  ai  ', page: '3' });
    expect(q.search).toBe('ai');
    expect(q.page).toBe(3);
  });
  it('rejects page=0, bad sort, 500-char search', () => {
    expect(listListingsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listListingsQuerySchema.safeParse({ sort: 'bogus' }).success).toBe(false);
    expect(listListingsQuerySchema.safeParse({ search: 'a'.repeat(500) }).success).toBe(false);
  });
  it('rejects page=10001 and accepts page=10000', () => {
    expect(listListingsQuerySchema.safeParse({ page: '10001' }).success).toBe(false);
    expect(listListingsQuerySchema.safeParse({ page: '10000' }).success).toBe(true);
  });
  it('accepts offline mode (query layer treats offline as offline+hybrid)', () => {
    expect(listListingsQuerySchema.parse({ mode: 'offline' }).mode).toBe('offline');
  });
});
