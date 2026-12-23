/* Imports the HackVault dataset, plus the winners and checks kept in data/, into past_projects.
 * Usage: tsx scripts/seed-vault.ts [path] (--test | --prod) [--prune [--force-prune]]
 * --test -> TEST_DATABASE_URL, --prod -> DATABASE_URL_UNPOOLED. --prune deletes vault rows not in the cleaned set.
 * Default path: <repo root>/../hackvault/data/projects_seed.json. Prints counts only. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { sql, and, eq, isNotNull, notInArray } from 'drizzle-orm';
import * as schema from '../lib/db/schema';
import { applyChecks, cleanVault, confirmed, prunePlan, type RawVaultRecord, type VaultChecks } from '../lib/vault/clean';
import { computeMatchesForPending } from '../lib/vault/match';

config({ path: '.env.local', quiet: true });

const BATCH = 500;
const args = process.argv.slice(2);
const test = args.includes('--test');
const prod = args.includes('--prod');
const prune = args.includes('--prune');
const force = args.includes('--force-prune');
if (test === prod) {
  console.error('usage: tsx scripts/seed-vault.ts [path] (--test | --prod) [--prune [--force-prune]]');
  process.exit(1);
}
const ROOT = path.resolve(__dirname, '..');
const DEFAULTS = [path.join(ROOT, '..', 'hackvault', 'data', 'projects_seed.json'), path.join(ROOT, '..', '..', 'hackvault', 'data', 'projects_seed.json')]; // repo, or worktree under wt/
const file = path.resolve(args.find((a) => !a.startsWith('--')) ?? DEFAULTS.find((p) => existsSync(p)) ?? DEFAULTS[0]);
const url = test ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error(test ? 'TEST_DATABASE_URL is not set' : 'DATABASE_URL_UNPOOLED is not set');

async function main() {
  const db = drizzle(neon(url!), { schema });
  const { pastProjects: t } = schema;
  const raws = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as RawVaultRecord[];
  const data = <T,>(name: string) => JSON.parse(readFileSync(path.join(ROOT, 'data', name), 'utf8')) as T;
  const checks = data<VaultChecks>('vault-checks.json');
  const old = cleanVault(raws);
  const added = cleanVault(data<RawVaultRecord[]>('winners-added.json'));
  const rows = [...applyChecks(old.rows, checks), ...confirmed(added.rows, checks.checkedAt)];
  const dropped = old.dropped + added.dropped, suspect = old.suspect + added.suspect;
  const tally = Object.entries(rows.reduce<Record<string, number>>((n, r) => { const k = r.verified ?? 'not checked'; n[k] = (n[k] ?? 0) + 1; return n; }, {}));
  console.log(`[seed-vault] vault=${old.rows.length} added=${added.rows.length} ${tally.map(([k, n]) => `${k}=${n}`).join(' ')}`);
  const ex = (c: string) => sql.raw(`excluded.${c}`);
  const [{ n: existing }] = (await db.execute(sql`select count(*)::int as n from past_projects where origin = 'vault'`)).rows as { n: number }[];
  const plan = prunePlan(rows.length, existing, force);
  if (plan === 'empty' || (prune && plan === 'shrink')) {
    console.error(plan === 'empty'
      ? '[seed-vault] cleaned set is empty; refusing to write'
      : `[seed-vault] refusing to prune: cleaned=${rows.length} existing=${existing} (<50%); pass --force-prune to override`);
    process.exit(1);
  }
  console.log(`[seed-vault] target=${test ? 'test' : 'prod'}`);
  for (let i = 0; i < rows.length; i += BATCH) {
    await db.insert(t).values(rows.slice(i, i + BATCH)).onConflictDoUpdate({
      target: t.uid,
      set: {
        origin: ex('origin'), sourceUrl: ex('source_url'), hackathonName: ex('hackathon_name'), hackathonUrl: ex('hackathon_url'),
        company: ex('company'), year: ex('year'), place: ex('place'), prizeLabel: ex('prize_label'), track: ex('track'),
        category: ex('category'), suspectPlace: ex('suspect_place'), domain: ex('domain'), themes: ex('themes'), tags: ex('tags'),
        usesAi: ex('uses_ai'), title: ex('title'), tagline: ex('tagline'), team: ex('team'), teamSize: ex('team_size'),
        github: ex('github'), demo: ex('demo'), video: ex('video'),
        award: ex('award'), announcement: ex('announcement'), verified: ex('verified'), verifiedAt: ex('verified_at'), // story is left alone: it is fetched later
      },
    });
  }
  if (prune) {
    const gone = await db.delete(t)
      .where(and(eq(t.origin, 'vault'), notInArray(t.uid, rows.map((r) => r.uid))))
      .returning({ id: t.id });
    console.log(`[seed-vault] pruned=${gone.length}`);
  }
  // stored matches were made against the old set; redo them now; a later scrape finishes any that fail here
  await db.update(schema.listings).set({ matchedHash: null }).where(isNotNull(schema.listings.matchedHash));
  console.log(`[seed-vault] matches redone for ${await computeMatchesForPending(2000, db)} listings`);
  const res = await db.execute(sql`select count(*)::int as total, count(*) filter (where suspect_place)::int as suspect from past_projects where origin = 'vault'`);
  const c = (res.rows as { total: number; suspect: number }[])[0];
  console.log(`[seed-vault] input=${raws.length} rows=${rows.length} dropped=${dropped} suspect=${suspect}`);
  console.log(`[seed-vault] db vault rows=${c.total} suspect=${c.suspect}`);
}

main().catch((e) => {
  console.error('[seed-vault] failed:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
});
