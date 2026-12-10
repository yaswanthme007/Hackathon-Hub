import { describe, it, expect } from 'vitest';
import { scoreProject, extractTerms } from '@/lib/vault/match';

const q = { terms: ['health', 'ai'], tags: ['ai', 'health'], domains: ['healthtech'] };
const base = { tags: [] as string[], themes: [] as string[], domain: null as string | null, place: null as number | null, suspectPlace: false, rank: 0 };

describe('scoreProject', () => {
  it('adds fts rank x1', () => {
    expect(scoreProject(q, { ...base, rank: 0.4 })).toBeCloseTo(0.4);
  });
  it('adds 0.5 per tag, theme and domain overlap', () => {
    const p = { ...base, tags: ['AI', 'Health', 'x'], themes: ['health'], domain: 'HealthTech' };
    expect(scoreProject(q, p)).toBeCloseTo(0.5 * 2 + 0.5 * 1 + 0.5);
  });
  it('place bonus 0.3 / 0.2 / 0.1', () => {
    expect(scoreProject(q, { ...base, place: 1 })).toBeCloseTo(0.3);
    expect(scoreProject(q, { ...base, place: 2 })).toBeCloseTo(0.2);
    expect(scoreProject(q, { ...base, place: 3 })).toBeCloseTo(0.1);
    expect(scoreProject(q, { ...base, place: 4 })).toBe(0);
  });
  it('suspect place gets no bonus', () => {
    expect(scoreProject(q, { ...base, place: 1, suspectPlace: true })).toBe(0);
  });
});

describe('extractTerms', () => {
  it('drops stopwords and dedupes', () => {
    const t = extractTerms('The AI health app and the health tracker');
    expect(t).toContain('health');
    expect(t).not.toContain('the');
    expect(t.filter((x) => x === 'health')).toHaveLength(1);
  });
  it('empty text yields no terms', () => expect(extractTerms('  ')).toEqual([]));
});
