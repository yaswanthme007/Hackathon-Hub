import { expect } from 'vitest';
import type { ListingInput } from '@/lib/listings/types';

export function expectValidListings(items: ListingInput[], source: string) {
  expect(items.length).toBeGreaterThanOrEqual(1);
  for (const i of items) {
    expect(i.source).toBe(source);
    expect(i.title).toBeTruthy();
    expect(i.externalId).toBeTruthy();
    expect(i.url.startsWith('https://')).toBe(true);
    expect(['online', 'offline', 'hybrid']).toContain(i.mode);
    for (const d of [i.registrationDeadline, i.startsAt, i.endsAt]) {
      if (d !== null) {
        expect(d).toBeInstanceOf(Date);
        expect(Number.isNaN(d.getTime())).toBe(false);
      }
    }
  }
}

export const GARBAGE: unknown[] = [{}, null, undefined, { data: 'garbage' }, 'x', 42, { hits: 'x' }, { response: 'x' }, { hackathons: 'x' }];
