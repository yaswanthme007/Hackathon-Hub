import { isIP } from 'node:net';
import { lookup as dnsLookup } from 'node:dns/promises';

export type SafeFetchErrorCode = 'bad_scheme' | 'private_address' | 'too_many_redirects' | 'timeout';

export class SafeFetchError extends Error {
  constructor(public code: SafeFetchErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SafeFetchError';
  }
}

function isPrivateV4(parts: number[]): boolean {
  const [a, b] = parts;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** Expand an IPv6 literal (valid per isIP) into 8 16-bit groups. */
function expandV6(ip: string): number[] | null {
  let s = ip.split('%')[0];
  const dotted = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const p = dotted[1].split('.').map(Number);
    s = s.slice(0, -dotted[1].length) + ((p[0] << 8) | p[1]).toString(16) + ':' + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const groups = [...head, ...Array(fill).fill('0'), ...tail].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g)) ? groups : null;
}

/** True for loopback/private/link-local/CGNAT/unspecified addresses. Non-IP input fails closed (true). */
export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPrivateV4(ip.split('.').map(Number));
  if (kind === 6) {
    const g = expandV6(ip);
    if (!g) return true;
    if (g.every((x) => x === 0)) return true; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
      return isPrivateV4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255]); // IPv4-mapped
    }
    if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10
    return false;
  }
  return true;
}

export interface SafeFetchOptions {
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  lookup?: (host: string) => Promise<string[]>;
  /** Injection point for tests; defaults to global fetch. */
  fetch?: typeof fetch;
}

export interface SafeFetchResult {
  finalUrl: string;
  status: number;
  text: string;
  truncated: boolean;
}

const defaultLookup = async (host: string) => (await dnsLookup(host, { all: true })).map((r) => r.address);

async function assertPublic(url: URL, lookup: (h: string) => Promise<string[]>) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SafeFetchError('bad_scheme', `Unsupported scheme: ${url.protocol}`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [host] : await lookup(host);
  if (addrs.length === 0 || addrs.some(isPrivateAddress)) {
    throw new SafeFetchError('private_address', 'Target resolves to a private address');
  }
}

async function readCapped(res: Response, maxBytes: number) {
  if (!res.body) return { text: '', truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.length > maxBytes) {
      chunks.push(value.slice(0, maxBytes - total));
      total = maxBytes;
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
    total += value.length;
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.length; }
  return { text: new TextDecoder().decode(buf), truncated };
}

export async function safeFetchText(url: string, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const { maxBytes = 1_048_576, timeoutMs = 10_000, maxRedirects = 3, lookup = defaultLookup } = opts;
  const doFetch = opts.fetch ?? globalThis.fetch;
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    let current: URL;
    try { current = new URL(url); } catch { throw new SafeFetchError('bad_scheme', 'Invalid URL'); }
    for (let hop = 0; ; hop++) {
      await assertPublic(current, lookup);
      const res = await doFetch(current.toString(), { redirect: 'manual', signal });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        await res.body?.cancel().catch(() => {});
        if (hop >= maxRedirects) throw new SafeFetchError('too_many_redirects');
        try { current = new URL(res.headers.get('location')!, current); } catch { throw new SafeFetchError('bad_scheme', 'Invalid redirect'); }
        continue;
      }
      const { text, truncated } = await readCapped(res, maxBytes);
      return { finalUrl: current.toString(), status: res.status, text, truncated };
    }
  } catch (e) {
    if (e instanceof SafeFetchError) throw e;
    if (signal.aborted) throw new SafeFetchError('timeout', 'Request timed out');
    throw e;
  }
}
