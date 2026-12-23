#!/usr/bin/env node
// Sends a project's STATUS.md progress to HackathonHub. No dependencies.
//   node hub-report.mjs [folder]          send now and print the result
//   node hub-report.mjs --hook            for a Claude Code Stop hook: silent, never blocks Claude
//   node hub-report.mjs --dry [folder]    print what would be sent
// Needs HUB_URL and HUB_TOKEN (create the token in Settings), or ~/.hackhub.json {"url","token"}.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SECTIONS = { done: 'done', 'in progress': 'inProgress', next: 'next', blockers: 'blockers' };
const clean = (s) => s.replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^\[[ x]\]\s*/i, '').replace(/^\d{4}-\d{2}-\d{2}:\s*/, '').trim();
const empty = (s) => /^(none|nothing|n\/a|-)\b[.\s]*$/i.test(s);

export function parseStatus(md, folder) {
  const out = { name: path.basename(folder), goal: null, done: [], inProgress: [], next: [], blockers: [] };
  let section = '';
  let explicit = null;
  let listingUrl = null;
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    explicit ??= line.match(/^\W*progress\W+(\d{1,3})\s*%/i)?.[1] ?? null;
    listingUrl ??= line.match(/^\W*hackathon\W+(https?:\/\/\S+)/i)?.[1] ?? null;
    const h1 = line.match(/^#\s+(.+)/);
    const h2 = line.match(/^##\s+([^—–-]+)/);
    if (h1) out.name = clean(h1[1]).slice(0, 120);
    else if (h2) section = h2[1].trim().toLowerCase();
    else if (section === 'goal' && line.trim() && !out.goal) out.goal = clean(line).slice(0, 400);
    else if (SECTIONS[section]) {
      const item = line.match(/^(?:[-*]|\d+[.)])\s+(.+)/); // top-level bullets only
      const text = item && clean(item[1]);
      if (text && !empty(text) && out[SECTIONS[section]].length < 40) out[SECTIONS[section]].push(text.slice(0, 300));
    }
  }
  const total = out.done.length + out.inProgress.length + out.next.length;
  const percent = explicit !== null ? Math.min(100, Number(explicit)) : total ? Math.round((out.done.length / total) * 100) : 0;
  const key = createHash('sha256').update(path.resolve(folder).toLowerCase()).digest('hex').slice(0, 24);
  return { key, ...out, percent, ...(listingUrl ? { listingUrl } : {}) };
}

/** STATUS.md in this folder or the nearest parent, stopping at the home folder. */
export function findStatus(from) {
  let dir = path.resolve(from);
  for (;;) {
    const f = path.join(dir, 'STATUS.md');
    if (existsSync(f)) return f;
    const up = path.dirname(dir);
    if (up === dir || dir === homedir()) return null;
    dir = up;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const hook = args.includes('--hook');
  const fail = (m) => { if (!hook) console.error(m); process.exit(hook ? 0 : 1); };
  try {
    const file = findStatus(args.find((a) => !a.startsWith('--')) ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
    if (!file) return fail('No STATUS.md found.');
    const report = parseStatus(readFileSync(file, 'utf8'), path.dirname(file));
    if (args.includes('--dry')) return console.log(JSON.stringify(report, null, 2));
    const cfgFile = path.join(homedir(), '.hackhub.json');
    const cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {};
    const url = process.env.HUB_URL ?? cfg.url;
    const token = process.env.HUB_TOKEN ?? cfg.token;
    if (!url || !token) return fail('Set HUB_URL and HUB_TOKEN, or create ~/.hackhub.json with "url" and "token".');
    const target = new URL('/api/me/builds/report', url);
    if (target.protocol !== 'https:' && target.hostname !== 'localhost') return fail('HUB_URL must use https.');
    const res = await fetch(target, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(report) });
    if (!res.ok) return fail(`HackathonHub answered ${res.status}.`);
    if (!hook) console.log(`${report.name}: ${report.percent}% sent.`);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
