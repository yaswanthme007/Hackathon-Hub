import { describe, it, expect } from 'vitest';
import { isCronAuthorized } from '@/lib/http/cronAuth';

const req = (auth?: string) => new Request('http://x/api/cron/scrape', { headers: auth ? { authorization: auth } : {} });

describe('isCronAuthorized', () => {
  it('accepts the right bearer', () => expect(isCronAuthorized(req('Bearer s3cret'), 's3cret')).toBe(true));
  it('rejects wrong bearer', () => expect(isCronAuthorized(req('Bearer nope!!'), 's3cret')).toBe(false));
  it('rejects wrong-length bearer', () => expect(isCronAuthorized(req('Bearer s'), 's3cret')).toBe(false));
  it('rejects missing header', () => expect(isCronAuthorized(req(), 's3cret')).toBe(false));
  it('rejects raw secret without Bearer prefix', () => expect(isCronAuthorized(req('s3cret'), 's3cret')).toBe(false));
  it('rejects when secret unset or empty', () => {
    expect(isCronAuthorized(req('Bearer '), undefined)).toBe(false);
    expect(isCronAuthorized(req('Bearer undefined'), undefined)).toBe(false);
    expect(isCronAuthorized(req('Bearer '), '')).toBe(false);
  });
});
