import axios from 'axios';

export const SCRAPER_UA = 'HackathonHub/2.0 (personal)';
const DEFAULT_TIMEOUT_MS = 20_000;

export interface PoliteOpts {
  params?: Record<string, string | number>;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function politeGet<T>(url: string, opts: PoliteOpts = {}): Promise<T> {
  const res = await axios.get<T>(url, {
    params: opts.params,
    timeout: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    headers: { 'User-Agent': SCRAPER_UA, Accept: 'application/json', ...opts.headers },
  });
  return res.data;
}

export async function politePost<T>(url: string, body: unknown, opts: PoliteOpts = {}): Promise<T> {
  const res = await axios.post<T>(url, body, {
    params: opts.params,
    timeout: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    headers: {
      'User-Agent': SCRAPER_UA,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...opts.headers,
    },
  });
  return res.data;
}
