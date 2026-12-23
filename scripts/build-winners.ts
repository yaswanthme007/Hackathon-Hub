/* Builds the web app's winner data from the checks and the announcements.
 *   tsx scripts/build-winners.ts dev      reads DEV challenge announcements and the winning posts (public API, cached in .vault-check/dev)
 *   tsx scripts/build-winners.ts pages    makes sure each hand-kept announcement still names its projects
 *   tsx scripts/build-winners.ts write    writes data/winners-added.json and data/vault-checks.json
 * The desktop vault's own file is read, never written. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { devRow, eventName, parseAnnounced, parseDevWinners, type AnnouncedRow, type DevArticle } from '../lib/vault/announced';
import { names, youtubeId } from '../lib/vault/check';

const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(ROOT, '.vault-check');
const DEV = path.join(CACHE, 'dev');
const UA = { 'User-Agent': 'HackathonHub/2.0 (personal)' };
mkdirSync(DEV, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = <T,>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;
const listFile = path.join(ROOT, 'data', 'announced-winners.txt');

/** Challenge posts and the company behind each. Writing contests and design-only challenges are left out. */
const SPONSORS: [RegExp, string][] = [
  [/gemma 4|google ai multimodal/i, 'Google'], [/github|copilot/i, 'GitHub'], [/amazon|aws/i, 'Amazon'], [/azure/i, 'Microsoft'], [/alibaba/i, 'Alibaba Cloud'],
  [/auth0/i, 'Okta'], [/heroku/i, 'Salesforce'], [/cloudflare/i, 'Cloudflare'], [/twilio/i, 'Twilio'], [/mongodb/i, 'MongoDB'], [/redis/i, 'Redis'], [/notion/i, 'Notion'],
  [/linode/i, 'Akamai'], [/coze/i, 'ByteDance'], [/algolia/i, 'Algolia'], [/kendoreact/i, 'Progress'], [/n8n|bright data/i, 'Bright Data'], [/assemblyai/i, 'AssemblyAI'],
  [/deepgram/i, 'Deepgram'], [/netlify/i, 'Netlify'], [/neon/i, 'Neon'], [/wix/i, 'Wix'], [/stellar/i, 'Stellar'], [/pulumi/i, 'Pulumi'], [/tiger data|pgai/i, 'Tiger Data'],
  [/appwrite/i, 'Appwrite'], [/sanity/i, 'Sanity'], [/\bmux\b/i, 'Mux'], [/runner h/i, 'H Company'], [/storyblok/i, 'Storyblok'], [/postmark/i, 'Postmark'], [/pinata/i, 'Pinata'], [/nylas/i, 'Nylas'],
  [/permit\.io/i, 'Permit.io'], [/refine/i, 'Refine'], [/xano/i, 'Xano'], [/presage/i, 'Presage'], [/devcycle/i, 'DevCycle'], [/midnight/i, 'Midnight Network'], [/agent\.ai/i, 'Agent.ai'], [/cross-platform/i, 'Uno Platform'],
];
type Post = DevArticle & { id: number; published_at: string };
const announcements = () => {
  const dir = existsSync(path.join(DEV, 'index.json')) ? json<number[]>(path.join(DEV, 'index.json')) : [];
  return dir.map((id) => json<Post>(path.join(DEV, `${id}.json`))).flatMap((a) => {
    const company = SPONSORS.find(([re]) => re.test(a.title))?.[1];
    if (!company || /writing|hacktoberfest|weekend/i.test(a.title)) return [];
    const hackathon = eventName(a.title);
    return [{ company, hackathon, year: Number(a.published_at.slice(0, 4)), announcement: a.url, entries: parseDevWinners(a.body_markdown ?? '').filter((e) => e.award !== 'Honorable mention' && !/^write about/i.test(e.award)) }];
  });
};
const cacheName = (p: string) => path.join(DEV, `${p.replace('/', '__')}.json`);

async function dev() {
  const all: { id: number; title: string }[] = [];
  for (let page = 1; page <= 3; page++) {
    let list: { id: number; title: string }[] | null = null;
    for (let i = 0; i < 4 && !list; i++) {
      if (i) await sleep(3000 * i);
      list = await fetch(`https://dev.to/api/articles?username=devteam&per_page=1000&page=${page}`, { headers: UA, signal: AbortSignal.timeout(40_000) })
        .then((r) => (r.ok ? (r.json() as Promise<{ id: number; title: string }[]>) : null)).catch(() => null);
    }
    if (!list) throw new Error(`the DEV post list did not load (page ${page}); run this step again`);
    all.push(...list);
    await sleep(700);
  }
  const ids = all.filter((a) => /winner/i.test(a.title) && /challenge|hackathon|contest/i.test(a.title) && !/^join|delay|extending|update on/i.test(a.title)).map((a) => a.id);
  const get = async (url: string, file: string) => {
    if (existsSync(file)) return;
    for (let i = 0; i < 4; i++) {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) }).catch(() => null);
      if (r?.ok) { writeFileSync(file, await r.text()); break; }
      if (r && r.status === 404) { writeFileSync(file, 'null'); break; }
      await sleep(3000 * (i + 1));
    }
    await sleep(600);
  };
  const pool = async (jobs: [string, string][]) => { let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < jobs.length) await get(...jobs[i++]); })); };
  await pool(ids.map((id) => [`https://dev.to/api/articles/${id}`, path.join(DEV, `${id}.json`)]));
  writeFileSync(path.join(DEV, 'index.json'), JSON.stringify(ids.filter((id) => existsSync(path.join(DEV, `${id}.json`)))));
  const paths = [...new Set(announcements().flatMap((a) => a.entries.map((e) => e.path)))];
  await pool(paths.map((p) => [`https://dev.to/api/articles/${p}`, cacheName(p)]));
  const unread = [...ids.filter((id) => !existsSync(path.join(DEV, `${id}.json`))), ...paths.filter((p) => !existsSync(cacheName(p)))];
  console.log(`[dev] ${announcements().length} challenges, ${paths.length} winning posts, ${unread.length} not read yet`);
  if (unread.length) throw new Error('some posts did not load; run this step again');
}

async function pages() {
  const rows = parseAnnounced(readFileSync(listFile, 'utf8'));
  const urls = [...new Set(rows.map((r) => r.announcement))];
  const missing: string[] = [];
  await Promise.all(urls.map(async (u) => {
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(40_000) }).catch(() => null);
    const text = r?.ok ? (await r.text()).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&#8217;/g, "'").replace(/&amp;/g, '&') : '';
    for (const row of rows.filter((x) => x.announcement === u)) if (!names(text, row.project)) missing.push(`${row.project} | ${r?.status ?? 'no answer'} ${u}`);
  }));
  console.log(`[pages] ${rows.length - missing.length} of ${rows.length} projects are named on their announcement`);
  if (missing.length) console.log(missing.join('\n'));
}

function write() {
  const hand = parseAnnounced(readFileSync(listFile, 'utf8'));
  const skipped: string[] = [];
  const seen = new Set(hand.map((r) => r.uid));
  const fromDev: AnnouncedRow[] = [];
  for (const ev of announcements()) for (const e of ev.entries) {
    const a = existsSync(cacheName(e.path)) ? json<DevArticle | null>(cacheName(e.path)) : null;
    const row = a && devRow(a, ev, e.award);
    if (!row || seen.has(row.uid)) { skipped.push(`${e.path} (${!a ? 'post is gone' : !row ? 'no title or text' : 'same name twice'})`); continue; }
    seen.add(row.uid);
    fromDev.push(row);
  }
  writeFileSync(path.join(ROOT, 'data', 'winners-added.json'), `[\n${[...hand, ...fromDev].map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
  type Check = { uid: string; verified: string; video: string; repo: string };
  const checks = json<Check[]>(path.join(CACHE, 'report.json'));
  // YouTube answers 403 for private or no-embed videos, which may still open; only 404 means deleted
  const deleted = new Set(readFileSync(path.join(CACHE, 'videos.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { url: string; status: number }).filter((v) => v.status === 404).map((v) => v.url));
  const seedFile = [path.join(ROOT, '..', 'hackvault', 'data', 'projects_seed.json'), path.join(ROOT, '..', '..', 'hackvault', 'data', 'projects_seed.json')].find((p) => existsSync(p));
  if (!seedFile) throw new Error('the vault file is needed to match videos to rows');
  const video = new Map((JSON.parse(readFileSync(seedFile, 'utf8').replace(/^\uFEFF/, '')) as { uid: string; video?: string }[]).map((r) => [r.uid, youtubeId(r.video)]));
  writeFileSync(path.join(ROOT, 'data', 'vault-checks.json'), JSON.stringify({
    checkedAt: new Date().toISOString().slice(0, 10),
    rows: Object.fromEntries(checks.map((c) => [c.uid, { v: c.verified[0], ...(c.video === 'gone' && deleted.has(video.get(c.uid) ?? '') ? { video: 0 } : {}), ...(c.repo === 'gone' ? { repo: 0 } : {}) }])),
  }));
  console.log(`[write] ${hand.length} from announcements, ${fromDev.length} from DEV challenges, ${skipped.length} skipped; ${checks.length} vault rows checked`);
  if (skipped.length) console.log(skipped.join('\n'));
}

const STEPS = { dev, pages, write };
async function main() {
  const steps = process.argv.slice(2);
  if (!steps.length || steps.some((s) => !(s in STEPS))) throw new Error(`usage: tsx scripts/build-winners.ts ${Object.keys(STEPS).join('|')} ...`);
  for (const s of steps) await STEPS[s as keyof typeof STEPS]();
}
main().catch((e) => { console.error('[build-winners] failed:', e instanceof Error ? e.message : e); process.exit(1); });
