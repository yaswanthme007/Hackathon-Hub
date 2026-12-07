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

/** Merge caller headers under our defaults; the User-Agent can never be overridden. */
function buildHeaders(defaults: Record<string, string>, extra?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(extra ?? {})) {
    if (k.toLowerCase() !== 'user-agent') out[k] = v;
  }
  return { ...defaults, ...out, 'User-Agent': SCRAPER_UA };
}

export async function politeGet<T>(url: string, opts: PoliteOpts = {}): Promise<T> {
  const res = await axios.get<T>(url, {
    params: opts.params,
    timeout: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    headers: buildHeaders({ Accept: 'application/json' }, opts.headers),
  });
  return res.data;
}

export async function politePost<T>(url: string, body: unknown, opts: PoliteOpts = {}): Promise<T> {
  const res = await axios.post<T>(url, body, {
    params: opts.params,
    timeout: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    headers: buildHeaders({ Accept: 'application/json', 'Content-Type': 'application/json' }, opts.headers),
  });
  return res.data;
}
