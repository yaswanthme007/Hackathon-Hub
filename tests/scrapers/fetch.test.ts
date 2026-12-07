import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { fetchUnstop } from '@/lib/scrapers/unstop';
import { SCRAPERS } from '@/lib/scrapers';

vi.mock('axios');

describe('fetchUnstop', () => {
  beforeEach(() => vi.resetAllMocks());
  it('throws a clear error on HTTP 403', async () => {
    const err = Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true, response: { status: 403 } });
    vi.mocked(axios.post).mockRejectedValue(err);
    await expect(fetchUnstop()).rejects.toThrow('unstop: blocked (HTTP 403)');
  });
});

describe('SCRAPERS', () => {
  it('has all four sources', () => {
    expect(Object.keys(SCRAPERS).sort()).toEqual(['devfolio', 'devpost', 'hackerearth', 'unstop']);
  });
});
