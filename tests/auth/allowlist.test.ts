import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAllowedEmail } from '@/lib/auth/allowlist';

describe('isAllowedEmail', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('matches case-insensitively within a comma list', () => {
    expect(isAllowedEmail('Me@Gmail.com', 'me@gmail.com, x@y.z')).toBe(true);
  });
  it('rejects emails not in list', () => {
    expect(isAllowedEmail('other@gmail.com', 'me@gmail.com')).toBe(false);
  });
  it('fails closed on empty/undefined list', () => {
    expect(isAllowedEmail('me@gmail.com', '')).toBe(false);
    expect(isAllowedEmail('me@gmail.com', ' , ')).toBe(false);
  });
  it('fails closed when ALLOWED_EMAILS env is unset, and reads env by default', () => {
    vi.stubEnv('ALLOWED_EMAILS', '');
    expect(isAllowedEmail('me@gmail.com')).toBe(false);
    vi.stubEnv('ALLOWED_EMAILS', 'me@gmail.com');
    expect(isAllowedEmail('me@gmail.com')).toBe(true);
  });
  it('rejects null/undefined/empty email', () => {
    expect(isAllowedEmail(null, 'me@gmail.com')).toBe(false);
    expect(isAllowedEmail(undefined, 'me@gmail.com')).toBe(false);
    expect(isAllowedEmail('', 'me@gmail.com')).toBe(false);
  });
});
