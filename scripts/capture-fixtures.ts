/* Captures trimmed live API samples into lib/scrapers/__fixtures__/. Public listing data only. */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { politeGet, politePost, sleep } from '../lib/scrapers/http';

const DIR = path.join(__dirname, '..', 'lib', 'scrapers', '__fixtures__');
const N = 5;
const UNSTOP_HEADERS = { Referer: 'https://unstop.com/hackathons', Origin: 'https://unstop.com' };

/** Keep wrapper shape; slice every array of >N objects down to N (recursive). */
function trim(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) {
    const arr = v.length > N && typeof v[0] === 'object' ? v.slice(0, N) : v;
    return depth < 6 ? arr.map((x) => trim(x, depth + 1)) : arr;
  }
  if (v && typeof v === 'object' && depth < 6) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trim(x, depth + 1)]));
  }
  return v;
}

function save(name: string, data: unknown) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(path.join(DIR, `${name}.json`), JSON.stringify(trim(data), null, 2) + '\n');
  console.log(`saved ${name}.json`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function firstUnstopId(d: any): string | number | undefined {
  const list = d?.data?.data ?? d?.data ?? [];
  const first = Array.isArray(list) ? list[0] : undefined;
  return first?.id;
}

async function main() {
  const jobs: Array<[string, () => Promise<unknown>]> = [
    ['unstop', () =>
      politePost('https://unstop.com/api/public/opportunity/search-result', {
        opportunity: 'hackathon', page: 1, size: N, filters: { status: ['open', 'upcoming'] },
      }, { headers: UNSTOP_HEADERS })],
    ['devpost', () =>
      politeGet('https://devpost.com/api/hackathons', {
        params: { 'status[]': 'open', order_by: 'recently-added', per_page: N, page: 1 },
      })],
    ['hackerearth', () => politeGet('https://www.hackerearth.com/chrome-extension/events/')],
    ['devfolio', () =>
      politePost('https://api.devfolio.co/api/search/hackathons', { type: 'application_open', from: 0, size: N })],
  ];
  for (const [name, fn] of jobs) {
    try {
      const data = await fn();
      save(name, data);
      if (name === 'unstop') {
        const id = firstUnstopId(data);
        if (id !== undefined) {
          await sleep(1000);
          try { save('unstop-competition', await politeGet(`https://unstop.com/api/public/competition/${id}`, { headers: UNSTOP_HEADERS })); }
          catch (e) { console.error('unstop-competition FAILED', String(e)); }
        }
      }
    } catch (e) {
      console.error(`${name} FAILED`, String(e));
    }
    await sleep(1000);
  }
}
main();
