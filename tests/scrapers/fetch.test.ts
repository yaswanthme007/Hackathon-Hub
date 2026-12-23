import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { fetchUnstop } from '@/lib/scrapers/unstop';
import { SOURCE_NAMES } from '@/lib/listings/types';
import { SCRAPERS } from '@/lib/scrapers';

vi.mock('axios');

describe('fetchUnstop', () => {
  beforeEach(() => vi.resetAllMocks());
  it('throws a clear error on HTTP 403', async () => {
    const err = Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true, response: { status: 403 } });
    vi.mocked(axios.get).mockRejectedValue(err);
    await expect(fetchUnstop()).rejects.toThrow('unstop: blocked (HTTP 403)');
  });
});

describe('fetchUnstop paging', () => {
  it('asks for open hackathons and stops at the last page', async () => {
    vi.resetAllMocks();
    const page = (id: number) => ({ data: { data: { last_page: 2, data: [{ id, title: `H${id}`, public_url: `hackathons/h-${id}` }] } } });
    vi.mocked(axios.get).mockResolvedValueOnce(page(1)).mockResolvedValueOnce(page(2));
    expect((await fetchUnstop()).map((l) => l.externalId)).toEqual(['1', '2']);
    expect(vi.mocked(axios.get)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(axios.get).mock.calls[0][1]?.params).toMatchObject({ opportunity: 'hackathons', oppstatus: 'open', page: 1 });
  });
});

describe('SCRAPERS', () => {
  it('has every source', () => {
    expect(Object.keys(SCRAPERS).sort()).toEqual([...SOURCE_NAMES].sort());
  });
});
