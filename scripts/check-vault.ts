/* Checks every project in the vault against open sources. Slow on purpose, and it can be stopped and resumed.
 *   tsx scripts/check-vault.ts hackathons videos repos pages report
 * Progress lives in .vault-check/ (not in git). The vault file is read, never written. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkRow, devpostOrigin, githubRepo, youtubeId, type HackathonCheck, type LinkCheck, type PageCheck, type SeedRow } from '../lib/vault/check';

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, '.vault-check');
const VAULT = path.join(ROOT, '..', 'hackvault', 'data');
const UA = 'HackathonHub/2.0 (personal)';
mkdirSync(DIR, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One pace per step. Several refusals in a row mean the site does not want this, so the step stops instead of pushing on. */
function pacer(gapMs: number, workers: number) {
  let next = 0;
  let refused = 0;
  let stopped = false;
  const get = async (url: string, method = 'GET') => {
    for (let attempt = 0; ; attempt++) {
      const at = Math.max(Date.now(), next);
      next = at + gapMs;
      await sleep(at - Date.now());
      try {
        const r = await fetch(url, { method, headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25_000) });
        const body = method === 'HEAD' ? '' : await r.text();
        if (r.status === 429 || r.headers.get('cf-mitigated')) {
          if (++refused >= 3) stopped = true;
          if (stopped || attempt >= 2) return { status: 0, body: '' };
          next = Date.now() + Math.min(Number(r.headers.get('retry-after')) * 1000 || 30_000, 120_000);
          continue;
        }
        refused = 0;
        if (r.status >= 500 && attempt < 2) { await sleep(3000); continue; }
        return { status: r.status >= 500 ? 0 : r.status, body };
      } catch {
        if (attempt >= 2) return { status: 0, body: '' };
        await sleep(2000);
      }
    }
  };
  const run = async <T,>(items: T[], label: string, work: (x: T) => Promise<void>) => {
    let i = 0;
    let done = 0;
    const t0 = Date.now();
    await Promise.all(Array.from({ length: workers }, async () => {
      while (i < items.length && !stopped) {
        await work(items[i++]);
        if (++done % 200 === 0 || done === items.length) console.log(`[${label}] ${done}/${items.length} in ${Math.round((Date.now() - t0) / 1000)}s`);
      }
    }));
    if (stopped) console.log(`[${label}] stopped after ${done}/${items.length}: the site asked to slow down or refused`);
  };
  return { get, run };
}

const file = (n: string) => path.join(DIR, `${n}.jsonl`);
const read = <T,>(n: string): T[] => (existsSync(file(n)) ? readFileSync(file(n), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as T) : []);
const add = (n: string, row: unknown) => appendFileSync(file(n), `${JSON.stringify(row)}\n`);
const seed = () => JSON.parse(readFileSync(path.join(VAULT, 'projects_seed.json'), 'utf8').replace(/^\uFEFF/, '')) as SeedRow[];
const answered = <T extends { status: number; url: string }>(n: string) => new Map(read<T>(n).filter((r) => r.status !== 0).map((r) => [r.url, r]));

type Listed = { id: number; origin: string; title: string; winnersAnnounced: boolean };
const known = () => new Map<string, HackathonCheck>(read<Listed>('ended').map((h) => [h.origin, h]));

async function hackathons() {
  const { get, run } = pacer(400, 2);
  const have = known();
  const missing = new Map(seed().flatMap((r) => { const o = devpostOrigin(r.hackathon_url); return o && !have.has(o) ? [[o, String(r.hackathon)] as const] : []; }));
  await run([...missing], 'hackathons', async ([, title]) => {
    const { status, body } = await get(`https://devpost.com/api/hackathons?search=${encodeURIComponent(title)}`);
    if (status !== 200) return;
    for (const h of (JSON.parse(body) as { hackathons: Record<string, unknown>[] }).hackathons) {
      const origin = devpostOrigin(h.url);
      if (origin) add('ended', { id: h.id, origin, title: h.title, winnersAnnounced: h.winners_announced === true });
    }
  });
}

async function videos() {
  const { get, run } = pacer(125, 4);
  const have = answered<LinkCheck>('videos');
  const ids = [...new Set(seed().map((r) => youtubeId(r.video)).filter((x): x is string => !!x && !have.has(x)))];
  await run(ids, 'videos', async (id) => {
    const { status, body } = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    let title = '';
    try { title = String((JSON.parse(body) as { title?: string }).title ?? ''); } catch { /* an error page has no title */ }
    add('videos', { url: id, status, title });
  });
}

async function repos() {
  const { get, run } = pacer(500, 2);
  const have = answered<LinkCheck>('repos');
  const names = [...new Set(seed().map((r) => githubRepo(r.github)).filter((x): x is string => !!x && !have.has(x)))];
  await run(names, 'repos', async (name) => add('repos', { url: name, status: (await get(`https://github.com/${name}`, 'HEAD')).status }));
}

async function pages() {
  const { get, run } = pacer(300, 4);
  const have = answered<PageCheck>('pages');
  const urls = [...new Set(seed().filter((r) => String(r.uid).startsWith('ot-')).map((r) => String(r.url)))].filter((u) => !have.has(u));
  await run(urls, 'pages', async (url) => {
    const { status, body } = await get(url);
    add('pages', { url, status, text: body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ') });
  });
}

function report() {
  const input = { hackathons: known(), videos: answered<LinkCheck>('videos'), repos: answered<LinkCheck>('repos'), pages: answered<PageCheck>('pages') };
  const rows = seed().map((r) => ({ uid: r.uid, project: r.project, hackathonName: r.hackathon, url: r.url, ...checkRow(r, input) }));
  const tally = (k: keyof (typeof rows)[number]) => rows.reduce<Record<string, number>>((m, r) => { const v = String(r[k]); m[v] = (m[v] ?? 0) + 1; return m; }, {});
  writeFileSync(path.join(DIR, 'report.json'), JSON.stringify(rows, null, 1));
  console.log(JSON.stringify({ rows: rows.length, verified: tally('verified'), hackathon: tally('hackathon'), video: tally('video'), repo: tally('repo'), nameInVideo: tally('nameInVideo') }, null, 1));
  const other = rows.filter((r) => String(r.uid).startsWith('ot-') && r.verified !== 'announcement');
  console.log(other.map((r) => `${r.project} | ${r.hackathonName} | ${input.pages.get(String(r.url))?.status ?? 'unread'} ${r.url}`).join('\n'));
}

const STEPS = { hackathons, videos, repos, pages, report };
async function main() {
  const steps = process.argv.slice(2);
  if (!steps.length || steps.some((s) => !(s in STEPS))) throw new Error(`usage: tsx scripts/check-vault.ts ${Object.keys(STEPS).join('|')} ...`);
  for (const s of steps) await STEPS[s as keyof typeof STEPS]();
}
main().catch((e) => { console.error('[check-vault] failed:', e instanceof Error ? e.message : e); process.exit(1); });
