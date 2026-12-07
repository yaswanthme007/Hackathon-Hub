# Phase 0 — Backend Base Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Supabase with Neon + Drizzle + Auth.js v5, fix scrapers (incl. HackerEarth, add Devfolio), add the single pipeline, a daily scrape with heartbeats and a health endpoint, and keep the current UI working.

**Architecture:** Pure scrapers return `ListingInput[]`; one job (`runScrape`) upserts them, diffs dates into `listing_changes`, logs `scrape_runs`, and writes a `heartbeats` row. Route handlers are thin: zod-parse → query helper in `lib/` → JSON. Owner-only sign-in via an email allowlist. The old UI is rewired through a small pure compat adapter.

**Tech Stack:** Next.js 16.2 (App Router), TypeScript, drizzle-orm 0.45 + drizzle-kit 0.31, @neondatabase/serverless 1.2 (neon-http), next-auth 5.0.0-beta.32 + @auth/drizzle-adapter 1.11, zod 4, vitest 5, axios (existing).

**Spec:** `docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md` (v2, approved). Phase 0 section = "Backend base". Research: `docs/superpowers/research/2026-12-07-agent-reports.md`.

## Global Constraints

- Read `node_modules/next/dist/docs/` before writing Next code. Next 16: `params` in `route.ts` is a **Promise** (`const { id } = await params`); route handlers are not cached by default; `middleware` is now `proxy` (we use none).
- All timestamps stored as UTC `timestamptz`. Default display tz `Asia/Kolkata`.
- Every API input is validated with zod; invalid → 400 `{ error }`.
- `/api/me/*` routes: no session → 401; rows of another user → 404 (never 403, never leak existence).
- Sign-in allowed only if the Google email is in `ALLOWED_EMAILS` (comma-separated, case-insensitive).
- Cron/admin routes require `Authorization: Bearer ${CRON_SECRET}`; constant-time compare; never fall back to any other key.
- Never log or print `DATABASE_URL` or any secret.
- Scraper politeness: identifying UA `HackathonHub/2.0 (personal)`, ≥700 ms between pages of the same source, per-source timeout 90 s.
- Missing scraped value = unknown, never a change, never overwrites a stored non-null value with null. Date shifts < 5 min are not changes.
- Phase 0 creates only these tables: Auth.js (`users`, `accounts`, `verification_tokens`), `listings`, `user_listings`, `listing_changes`, `scrape_runs`, `heartbeats`. Others (milestones, notifications, past_projects, …) come in their phases with their own migrations (Claude's call: YAGNI, drizzle-kit migrations are cheap).
- Work on branch `phase0-backend` (not `main`).

## Review Focus

1. A source returns 0 rows or errors (site down, schema changed) → other sources still run, nothing is deleted or nulled, the run is logged `ok=false`, `/api/health` turns 503. Test owner: Task 5.
2. Search text with SQL/tsquery special chars (`'`, `%`, `_`, `:`, `&`, `!`, unbalanced quotes, 500-char input) → 200 with results or empty list, never 500. Test owner: Task 7.
3. Signed-in user tries to read/patch/delete another user's pipeline row or manual listing → 404. Test owner: Task 8.
4. `fetch-url` given `http://localhost`, `http://169.254.169.254/`, `http://[::1]`, `file:///`, a public URL that 302-redirects to a private IP, or a 50 MB page → rejected/capped without hanging. Test owner: Task 9.
5. Listings with null `registration_deadline` / `ends_at` → still listed (not treated as ended), sorted last under `sort=deadline`, excluded only by explicit deadline filters. Test owner: Task 7.

---

## File Structure

```
lib/db/index.ts              db client (neon-http) — `db`
lib/db/schema.ts             all phase-0 tables + enums
drizzle.config.ts            drizzle-kit config (uses DATABASE_URL_UNPOOLED)
drizzle/                     generated migrations
lib/listings/types.ts        ListingInput, Source, Mode
lib/listings/normalize.ts    normalizeUrl, contentHash, parsePrizeUsd, diffListing
lib/listings/query.ts        listListingsQuerySchema, listListings()
lib/listings/toLegacy.ts     toLegacyHackathon() (old Hackathon shape)
lib/scrapers/{unstop,devpost,hackerearth,devfolio}.ts   fetchX() + normalizeX()
lib/scrapers/http.ts         politeGet/politePost with UA, timeout, delay
lib/scrapers/__fixtures__/   captured JSON per source
scripts/capture-fixtures.ts  one-off: saves trimmed live responses as fixtures
lib/jobs/upsert.ts           upsertListings()
lib/jobs/scrape.ts           runScrape()
lib/jobs/heartbeat.ts        beat(), readHealth()
lib/auth/index.ts            Auth.js config: { handlers, auth, signIn, signOut }
lib/auth/allowlist.ts        isAllowedEmail()
lib/auth/require.ts          requireUserId()
lib/http/cronAuth.ts         isCronAuthorized()
lib/http/json.ts             badRequest/unauthorized/notFound helpers
lib/pipeline/*.ts            pipeline queries
lib/net/safeFetch.ts         SSRF-safe fetch
lib/compat.ts                stage ↔ old UI status mapping
app/api/auth/[...nextauth]/route.ts
app/api/listings/route.ts, app/api/hackathons/route.ts
app/api/me/listings/route.ts, app/api/me/listings/[id]/route.ts
app/api/me/manual-listing/route.ts, app/api/me/manual-listing/[id]/route.ts
app/api/hackathons/fetch-url/route.ts (rewrite)
app/api/cron/scrape/route.ts, app/api/health/route.ts
vercel.json, .env.example, vitest.config.ts
tests/**                     vitest specs (unit always; integration only when TEST_DATABASE_URL set)
```

Deleted: `lib/supabase.ts`, `lib/auth.ts` (v4), `app/api/scrape/`, `app/api/user/`, `supabase-schema.sql`, `supabase-new-tables.sql`, `cleanup-seed-data.sql`, `scripts/cleanup-seed.mjs`, `.github/workflows/scrape.yml`.

---

### Task 1: Tooling, DB client, schema, first migration

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`, `drizzle.config.ts`, `lib/db/index.ts`, `lib/db/schema.ts`, `.env.example`, `tests/db/schema.int.test.ts`, `drizzle/*` (generated)

**Interfaces:**
- Produces: `db` (drizzle neon-http instance) from `@/lib/db`; tables `users, accounts, verificationTokens, listings, userListings, listingChanges, scrapeRuns, heartbeats`; enums `sourceEnum ('unstop'|'devfolio'|'devpost'|'hackerearth'|'manual')`, `modeEnum ('online'|'offline'|'hybrid')`, `kindEnum ('hackathon'|'event')`, `stageEnum ('saved'|'applied'|'shortlisted'|'accepted'|'rejected')`, `changeKindEnum ('deadline_moved'|'round_added'|'results_posted'|'cancelled')`; types `Listing = typeof listings.$inferSelect`, `NewListing = typeof listings.$inferInsert`.

- [ ] **Step 1: Branch + deps**

```bash
git checkout -b phase0-backend
npm uninstall @supabase/supabase-js @supabase/ssr @supabase/auth-helpers-nextjs @supabase/auth-helpers-react @auth/supabase-adapter cheerio
npm install drizzle-orm@^0.45 @neondatabase/serverless@^1.2 next-auth@5.0.0-beta.32 @auth/drizzle-adapter@^1.11 zod@^4
npm install -D drizzle-kit@^0.31 vitest@^5 dotenv tsx
```
Confirm `cheerio` is unused first (`grep -r cheerio app lib components`); keep it if used.

Scripts in `package.json`: `"test": "vitest run"`, `"db:generate": "drizzle-kit generate"`, `"db:migrate": "drizzle-kit migrate"`, `"capture-fixtures": "tsx scripts/capture-fixtures.ts"`.

- [ ] **Step 2: Config files**

`vitest.config.ts`: node environment, `@` alias → repo root, loads `.env.local` via dotenv. `drizzle.config.ts`: `dialect: 'postgresql'`, `schema: './lib/db/schema.ts'`, `out: './drizzle'`, `dbCredentials.url = process.env.DATABASE_URL_UNPOOLED` (loaded from `.env.local`).
`.env.example` lists every name from spec "Env" (incl. `ALLOWED_EMAILS`, `TEST_DATABASE_URL`) with empty values.

- [ ] **Step 3: Write the failing integration test** `tests/db/schema.int.test.ts` (wrapped in `describe.skipIf(!process.env.TEST_DATABASE_URL)`)

```ts
it('creates phase-0 tables', async () => {
  const rows = await sql`select table_name from information_schema.tables where table_schema='public'`;
  const names = rows.map(r => r.table_name);
  for (const t of ['user','account','verificationToken','listings','user_listings','listing_changes','scrape_runs','heartbeats'])
    expect(names).toContain(t);
});
it('listings unique (source, external_id)', async () => { /* insert same pair twice → second throws code 23505 */ });
it('search tsvector is generated', async () => { /* insert title 'Quantum Agents Hack' → select where search @@ websearch_to_tsquery('english','quantum') returns it */ });
```
(Auth.js table names are whatever `@auth/drizzle-adapter`'s documented Postgres schema uses — copy its schema verbatim; adjust the list to match.)

- [ ] **Step 4: Run** `npx vitest run tests/db` with `TEST_DATABASE_URL` set → FAIL (tables missing).

`TEST_DATABASE_URL`: create a Neon branch `test` (`neon branches create --name test`), put its **unpooled** URL in `.env.local` as `TEST_DATABASE_URL`. Never print it.

- [ ] **Step 5: Implement `lib/db/schema.ts`** per spec "Data model" for the phase-0 tables:
  - `listings`: all spec columns except embedding-related; `kind` default `hackathon`; `timezone` default `'Asia/Kolkata'`; `tags`/`domains` `text[]` default `{}`; `analysis_status` text default `'pending'`; `search` = `tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(title,'')),'A') || setweight(to_tsvector('english', coalesce(organizer,'') || ' ' || array_to_string(tags,' ') || ' ' || array_to_string(domains,' ')),'B') || setweight(to_tsvector('english', coalesce(description,'')),'C')) STORED` (use a drizzle `customType` + `.generatedAlwaysAs(sql\`…\`)`; `array_to_string` is immutable-safe here). Indexes: unique(source, external_id); GIN(search); GIN(tags); btree(registration_deadline); btree(ends_at); btree(created_by).
  - `user_listings`: pk(user_id, listing_id), `stage` default `saved`, `notes`, `chat_links jsonb default '[]'`, `muted bool default false`, `created_at`, `updated_at`; FKs cascade.
  - `listing_changes`: `id uuid`, `listing_id` FK cascade, `field text`, `old text`, `new text`, `kind changeKindEnum`, `detected_at`; index(listing_id, detected_at).
  - `scrape_runs`: `id uuid`, `job text`, `source text null`, `started_at`, `finished_at`, `ok bool`, `count int`, `error text`.
  - `heartbeats`: `name text pk`, `last_ok_at`, `last_run_at`, `last_error text`, `duration_ms int`.
- `lib/db/index.ts`: `export const db = drizzle(neon(process.env.DATABASE_URL!), { schema })`.

- [ ] **Step 6: Generate + migrate test branch, run tests**

```bash
npm run db:generate
DATABASE_URL_UNPOOLED=$TEST_DATABASE_URL npm run db:migrate
npx vitest run tests/db
```
Expected: PASS. Then migrate the production branch: `npm run db:migrate`.

- [ ] **Step 7: Commit** `feat(db): neon + drizzle schema for phase 0`

---

### Task 2: Listing types and normalization helpers

**Files:**
- Create: `lib/listings/types.ts`, `lib/listings/normalize.ts`, `tests/listings/normalize.test.ts`

**Interfaces:**
- Produces:
  - `type Source = 'unstop'|'devfolio'|'devpost'|'hackerearth'`; `type Mode = 'online'|'offline'|'hybrid'`
  - `interface ListingInput { source: Source; externalId: string; url: string; title: string; description: string|null; imageUrl: string|null; organizer: string|null; prizeText: string|null; tags: string[]; mode: Mode; location: string|null; city: string|null; country: string|null; participants: number; registrationDeadline: Date|null; startsAt: Date|null; endsAt: Date|null; winnersAnnounced: boolean|null }`
  - `normalizeUrl(raw: string): string`
  - `contentHash(l: ListingInput): string` (sha256 hex of stable JSON of all fields except `participants`)
  - `parsePrizeUsd(text: string|null): number|null`
  - `diffListing(stored: Listing, incoming: ListingInput): { patch: Partial<NewListing>; changes: Array<{ field: 'registration_deadline'|'starts_at'|'ends_at'|'winners_announced'; old: string|null; new: string|null; kind: 'deadline_moved'|'results_posted' }> }`

- [ ] **Step 1: Failing tests** (`tests/listings/normalize.test.ts`)

```ts
expect(normalizeUrl('HTTPS://Unstop.com/hackathons/abc/?ref=x#top')).toBe('https://unstop.com/hackathons/abc');
expect(normalizeUrl('https://devpost.com/')).toBe('https://devpost.com');
expect(parsePrizeUsd('$10,000 in prizes')).toBe(10000);
expect(parsePrizeUsd('₹1,00,000')).toBe(1200);     // INR → USD at 1 USD = 83.33 INR, rounded to nearest 100
expect(parsePrizeUsd('Swag + goodies')).toBeNull();
expect(parsePrizeUsd(null)).toBeNull();
// diffListing
// - deadline moved by 2 days → changes=[{field:'registration_deadline', kind:'deadline_moved', old:<iso>, new:<iso>}], patch has new value
// - deadline moved by 3 minutes → no change, patch does not include the field
// - incoming registrationDeadline null while stored non-null → no change, patch does NOT null it
// - winnersAnnounced false→true → change kind 'results_posted'
// - title/description/participants differences → in patch, never in changes
// contentHash: equal for inputs differing only in participants; different when title differs
```

- [ ] **Step 2: Run** `npx vitest run tests/listings` → FAIL.
- [ ] **Step 3: Implement.** `normalizeUrl`: lowercase scheme+host, drop query, hash and trailing slash. `parsePrizeUsd`: first number after `$`/`USD` as USD; `₹`/`INR`/`Rs` → divide by 83.33, round to 100; Indian digit grouping accepted; otherwise null. `diffListing`: 5-minute threshold; null-incoming never overwrites.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(listings): normalization + diff helpers`

---

### Task 3: Polite HTTP + fixtures capture

**Files:**
- Create: `lib/scrapers/http.ts`, `scripts/capture-fixtures.ts`, `lib/scrapers/__fixtures__/{unstop,devpost,hackerearth,devfolio}.json`, `tests/scrapers/http.test.ts`

**Interfaces:**
- Produces: `politeGet<T>(url: string, opts?: { params?: Record<string,string|number>; timeoutMs?: number }): Promise<T>`, `politePost<T>(url: string, body: unknown, opts?): Promise<T>`, `sleep(ms: number): Promise<void>`, `const SCRAPER_UA = 'HackathonHub/2.0 (personal)'`.

- [ ] **Step 1: Failing test:** `politeGet` sends `User-Agent: HackathonHub/2.0 (personal)` and rejects after `timeoutMs` (mock axios adapter or `vi.spyOn(axios, 'request')`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with axios (default timeout 20 s). **Step 4: Run** → PASS.
- [ ] **Step 5: Capture fixtures.** `scripts/capture-fixtures.ts` calls each live endpoint once and writes trimmed JSON (first 5 items) to `lib/scrapers/__fixtures__/<source>.json`:
  - Unstop: `POST https://unstop.com/api/public/opportunity/search-result` `{ opportunity:'hackathon', page:1, size:5, filters:{ status:['open','upcoming'] } }` (endpoint allowed by robots `Allow: /api/public/*`).
  - Devpost: existing endpoint from current `lib/scrapers/devpost.ts`.
  - HackerEarth: `GET https://www.hackerearth.com/chrome-extension/events/` (old `/api/v3/challenges/` now 302→login).
  - Devfolio: `POST https://api.devfolio.co/api/search/hackathons` `{ type:'application_open', from:0, size:5 }`.
  Run `npm run capture-fixtures`; inspect files; if any endpoint fails, record the error in the task report and continue with the others (that source's scraper task then uses a hand-written fixture matching the shape found in the agent report).
- [ ] **Step 6: Commit** `chore(scrapers): polite http + captured fixtures`

---

### Task 4: Four pure scrapers

**Files:**
- Rewrite: `lib/scrapers/unstop.ts`, `lib/scrapers/devpost.ts`, `lib/scrapers/hackerearth.ts`
- Create: `lib/scrapers/devfolio.ts`, `lib/scrapers/index.ts`, `tests/scrapers/{unstop,devpost,hackerearth,devfolio}.test.ts`

**Interfaces:**
- Consumes: `ListingInput` (Task 2), `politeGet/politePost/sleep` (Task 3).
- Produces: per source `normalizeX(raw: unknown): ListingInput[]` and `fetchX(): Promise<ListingInput[]>`; `SCRAPERS: Record<Source, () => Promise<ListingInput[]>>` in `lib/scrapers/index.ts`. No DB imports in any scraper.

- [ ] **Step 1: Failing tests** — one per source, from its fixture:
  - returns ≥1 item; every item has non-empty `title`, `externalId`, `url` starting `https://`; `mode` ∈ Mode; dates are `Date` or null (never `Invalid Date`);
  - Unstop: `externalId` = competition `id` as string; `registrationDeadline` from `regnRequirements.end_regn_dt` when present, else `application_deadline`; tags include `required_skills` names.
  - Devpost: keeps current `parseDevpostDates` behavior (move existing cases into the test: "Nov 14 - Dec 15, 2025", "Dec 28 - Jan 05, 2027" year-crossing); `winnersAnnounced` from `winners_announced`; description HTML stripped.
  - HackerEarth: `url` absolute; `startsAt/endsAt` from `start_tz/end_tz`; description HTML stripped, ≤400 chars.
  - Devfolio: `url` = `https://<slug>.devfolio.co`; `registrationDeadline` = `reg_ends_at`; `winnersAnnounced` = `winner_announced`; `tags` from `themes[].name`.
  - Each `normalizeX` on `{}` / `null` / `{ data: 'garbage' }` returns `[]` (never throws).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (port mapping logic from old scrapers; drop all Supabase code; pagination caps: Unstop size 300 one page; Devpost 3 pages; HackerEarth single endpoint; Devfolio pages of 50 up to 300). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(scrapers): pure unstop/devpost/hackerearth/devfolio scrapers`

---

### Task 5: Upsert, change detection, scrape job, heartbeats

**Files:**
- Create: `lib/jobs/upsert.ts`, `lib/jobs/scrape.ts`, `lib/jobs/heartbeat.ts`, `tests/jobs/scrape.test.ts`, `tests/jobs/upsert.int.test.ts`

**Interfaces:**
- Consumes: `db`, tables, `diffListing`, `contentHash`, `parsePrizeUsd`, `SCRAPERS`.
- Produces:
  - `upsertListings(rows: ListingInput[]): Promise<{ inserted: number; updated: number; changes: number }>`
  - `runScrape(opts?: { sources?: Source[]; scrapers?: Partial<Record<Source, () => Promise<ListingInput[]>>> }): Promise<{ ok: boolean; results: Record<string, { ok: boolean; count: number; error?: string }>; durationMs: number }>`
  - `beat(name: 'scrape', r: { ok: boolean; error?: string; durationMs: number }): Promise<void>`
  - `readHealth(now?: Date): Promise<{ ok: boolean; checks: Record<string, { ok: boolean; lastOkAt: string|null; reason?: string }> }>` — `scrape` stale if `last_ok_at` older than 26 h or last run errored.

- [ ] **Step 1: Failing unit tests** (`tests/jobs/scrape.test.ts`, inject fake scrapers and a mocked `upsertListings` via `vi.mock`):
  - one scraper throws, another returns 3 rows → `results.devpost.ok=false`, other ok, overall `ok=false`, upsert called with the 3 rows;
  - scraper exceeding 90 s timeout (use fake timers) → marked failed, others complete;
  - a scraper returning `[]` → `ok=true, count=0`, upsert not called for it.
- [ ] **Step 2: Failing integration tests** (`upsert.int.test.ts`, skipIf no TEST_DATABASE_URL; truncate tables in `beforeEach`):
  - first upsert inserts N; second identical upsert → `updated` counts rows, `changes=0`, `last_seen_at` advanced;
  - deadline moved 2 days → one `listing_changes` row `deadline_moved`;
  - incoming deadline null → stored deadline unchanged;
  - `prize_usd` populated from `prizeText`.
  - cleanup: a listing with `ends_at` 61 days ago and no `user_listings` is deleted by `runScrape`; one with a `user_listings` row is kept; one with `ends_at` null is kept.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** `upsertListings`: load existing rows by (source, external_id) in one query, compute `diffListing` per row, `db.batch([...])` of `insert … on conflict (source, external_id) do update set <patch>, last_seen_at=now(), updated_at=now()` in chunks of 100, plus `listing_changes` inserts. `runScrape`: `Promise.allSettled` with per-source 90 s timeout, one `scrape_runs` row per source, cleanup (spec: non-manual, `ends_at < now() - 60 days`, no `user_listings`), then `beat('scrape', …)`; `ok` = all sources ok.
- [ ] **Step 5: Run** → PASS. **Step 6: Commit** `feat(jobs): scrape job with diffing, run log, heartbeat`

---

### Task 6: Auth.js v5 with owner allowlist

**Files:**
- Create: `lib/auth/index.ts`, `lib/auth/allowlist.ts`, `lib/auth/require.ts`, `tests/auth/allowlist.test.ts`
- Rewrite: `app/api/auth/[...nextauth]/route.ts`, `app/providers.tsx` (keep `SessionProvider` from `next-auth/react`)
- Delete: `lib/auth.ts`

**Interfaces:**
- Produces: `{ handlers, auth, signIn, signOut }` from `@/lib/auth`; `isAllowedEmail(email: string|null|undefined, list = process.env.ALLOWED_EMAILS): boolean`; `requireUserId(): Promise<string|null>` (returns `session.user.id` or null).

- [ ] **Step 1: Failing test:** `isAllowedEmail('Me@Gmail.com', 'me@gmail.com, x@y.z')` → true; `isAllowedEmail('other@gmail.com', 'me@gmail.com')` → false; empty/undefined list → false (fail closed); null email → false.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** NextAuth config: `adapter: DrizzleAdapter(db, { usersTable: users, accountsTable: accounts, verificationTokensTable: verificationTokens })`, `providers: [Google]` (reads `AUTH_GOOGLE_ID/SECRET`), `session: { strategy: 'jwt' }`, callbacks: `signIn({ user }) => isAllowedEmail(user.email)`, `jwt` puts `user.id` into `token.uid` on sign-in, `session` sets `session.user.id = token.uid`. Route file: `export const { GET, POST } = handlers`. Module augmentation for `session.user.id: string`.
- [ ] **Step 4: Run** → PASS; `npx tsc --noEmit` passes for these files.
- [ ] **Step 5: Commit** `feat(auth): auth.js v5 + drizzle adapter + owner allowlist`

---

### Task 7: Listings API + legacy `/api/hackathons`

**Files:**
- Create: `lib/listings/query.ts`, `lib/listings/toLegacy.ts`, `lib/http/json.ts`, `app/api/listings/route.ts`, `tests/listings/query.test.ts`, `tests/listings/query.int.test.ts`
- Rewrite: `app/api/hackathons/route.ts`

**Interfaces:**
- Consumes: `db`, `listings`, `requireUserId`.
- Produces:
  - `listListingsQuerySchema` (zod): `mode` ('all'|Mode, default 'all'), `search` (string ≤200, trimmed, optional), `tag`, `domain`, `sort` ('newest'|'deadline'|'participants'|'prize', default 'newest'), `deadline` ('all'|'today'|'week'|'month', default 'all'), `page` (int ≥1 default 1), `kind` ('hackathon'|'event', default 'hackathon').
  - `listListings(q: ListListingsQuery, userId: string|null): Promise<{ items: Listing[]; total: number; page: number; limit: 24 }>`
  - `toLegacyHackathon(l: Listing): Hackathon` (old `types/index.ts` shape: `source_url←url`, `prize_amount←prize_text`, `participants_count←participants`, `start_date←starts_at`, `end_date←ends_at`, ISO strings).
  - `badRequest(msg)`, `unauthorized()`, `notFound()` → `NextResponse`.

- [ ] **Step 1: Failing unit tests:** schema defaults; `page=0` / `sort=bogus` → zod error; search of 500 chars → error; `mode=offline` semantic noted in query (offline includes hybrid — keep old behavior).
- [ ] **Step 2: Failing integration tests** (seed 6 listings): search `"AI & ML!"`, `it's`, `100%_`, `:*`, unbalanced `"` → no throw; search `quantum` finds the title row (FTS); search `qu` (≤2 chars) falls back to `ILIKE` with `%`/`_` escaped; ended listings (`ends_at < now`) hidden; null `ends_at` shown; `sort=deadline` puts null deadlines last; `deadline=week` excludes null deadlines; manual listing of another user never returned; own manual listing returned when `userId` matches.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** FTS via `search @@ websearch_to_tsquery('english', $1)` (websearch syntax never throws on user text); fallback ILIKE for length ≤2 with escape. Visibility: `source <> 'manual' OR created_by = $userId`. Routes: `GET /api/listings` → `{ listings, total, page, limit }`; `GET /api/hackathons` → `{ hackathons: items.map(toLegacyHackathon), total, page, limit }` (old response shape). Invalid query → 400.
- [ ] **Step 5: Run** → PASS. **Step 6: Commit** `feat(api): listings search + legacy hackathons route`

---

### Task 8: Pipeline + manual listings API

**Files:**
- Create: `lib/pipeline/queries.ts`, `app/api/me/listings/route.ts`, `app/api/me/listings/[id]/route.ts`, `app/api/me/manual-listing/route.ts`, `app/api/me/manual-listing/[id]/route.ts`, `tests/pipeline/pipeline.int.test.ts`, `tests/pipeline/schemas.test.ts`
- Delete: `app/api/user/**`

**Interfaces:**
- Consumes: `requireUserId`, `normalizeUrl`, `db`, tables.
- Produces:
  - `type PipelineResponse` (exported) = `getPipeline(userId): Promise<{ items: Array<{ listing: Listing; stage: Stage; notes: string|null; chatLinks: ChatLink[]; muted: boolean; createdAt: string }>; stats: Record<Stage, number> & { total: number } }>`
  - `setStage(userId, listingId, stage): Promise<'ok'|'not_found'>` (upsert; listing must be visible to user)
  - `removeFromPipeline(userId, listingId): Promise<'ok'|'not_found'>`
  - `patchPipelineItem(userId, listingId, patch: { stage?; notes?; chatLinks?; muted? }): Promise<'ok'|'not_found'>`
  - `createManualListing(userId, input: ManualListingInput): Promise<{ listingId: string; linkedExisting: boolean }>` — normalized URL matches an existing non-manual listing's normalized `url` → only upsert pipeline row; else insert `source='manual'`, `external_id=randomUUID()`, `created_by=userId` + pipeline row, via `db.batch` with app-generated UUID.
  - `updateManualListing(userId, id, patch)`, `deleteManualListing(userId, id)` → `'ok'|'not_found'` (only `created_by=userId`).
  - Routes: `GET /api/me/listings` → `getPipeline`; `POST /api/me/listings` `{ listingId, stage }`; `DELETE /api/me/listings` `{ listingId }`; `PATCH /api/me/listings/[id]` body = patch; `POST /api/me/manual-listing` body = `ManualListingInput` (title required ≤200, url optional http(s), organizer, prizeText, mode, location, tags ≤20, description ≤2000, registrationDeadline/startsAt/endsAt ISO, stage default 'applied'); `PATCH/DELETE /api/me/manual-listing/[id]`.
  - `ChatLink` zod: `{ id: string; url: http(s) URL; label ≤80; platform: 'chatgpt'|'claude'|'other' }`, max 20.

- [ ] **Step 1: Failing schema tests:** chatLinks with `javascript:` URL rejected; 21 links rejected; unknown stage rejected.
- [ ] **Step 2: Failing integration tests** (two users A, B):
  - A sets stage `applied` on listing L → `getPipeline(A)` has it, `stats.applied=1`; B's pipeline empty;
  - B `patchPipelineItem(B, L, …)` → `not_found`; B `deleteManualListing(B, A's manual id)` → `not_found`; B `setStage` on A's manual listing → `not_found`;
  - `createManualListing(A, { url: 'https://Unstop.com/hackathons/x/?utm=1' })` when scraped listing has url `https://unstop.com/hackathons/x` → `linkedExisting=true`, no new listing row;
  - unauthenticated `GET /api/me/listings` → 401 (call route handler with mocked `auth()` returning null).
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** → PASS.
- [ ] **Step 6: Commit** `feat(api): single pipeline + manual listings`

---

### Task 9: SSRF-safe fetch-url

**Files:**
- Create: `lib/net/safeFetch.ts`, `tests/net/safeFetch.test.ts`
- Rewrite: `app/api/hackathons/fetch-url/route.ts` (keep its parsing logic + response shape; replace `fetch` with `safeFetchText`; auth via `requireUserId`)

**Interfaces:**
- Produces: `isPrivateAddress(ip: string): boolean`; `safeFetchText(url: string, opts?: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number; lookup?: (host: string) => Promise<string[]> }): Promise<{ finalUrl: string; status: number; text: string; truncated: boolean }>` — throws `SafeFetchError` with `code: 'bad_scheme'|'private_address'|'too_many_redirects'|'timeout'`.

- [ ] **Step 1: Failing tests:** `isPrivateAddress` true for `127.0.0.1`, `10.1.2.3`, `172.16.0.1`, `192.168.1.1`, `169.254.169.254`, `0.0.0.0`, `::1`, `fc00::1`, `fe80::1`, `::ffff:127.0.0.1`; false for `8.8.8.8`, `2606:4700::1111`. `safeFetchText('file:///etc/passwd')` → `bad_scheme`; host resolving (injected `lookup`) to `127.0.0.1` → `private_address`; redirect chain to a private host → `private_address` (mock fetch returning 302 with `Location`); body > `maxBytes` (default 1 MB) → `truncated=true`, read stops; timeout default 10 s → `timeout`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with `node:dns/promises` lookup (all addresses checked), `fetch(..., { redirect: 'manual' })` loop ≤3 redirects re-validating each hop, streamed body reader with byte cap, `AbortSignal.timeout`. Route keeps `export const runtime = 'nodejs'`.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `fix(security): ssrf-safe fetch-url`

---

### Task 10: Cron scrape route, health, scheduling, remove GitHub cron

**Files:**
- Create: `lib/http/cronAuth.ts`, `app/api/cron/scrape/route.ts`, `app/api/health/route.ts`, `vercel.json`, `tests/http/cronAuth.test.ts`, `tests/jobs/health.test.ts`
- Delete: `app/api/scrape/`, `.github/workflows/scrape.yml`

**Interfaces:**
- Consumes: `runScrape`, `readHealth`.
- Produces: `isCronAuthorized(req: Request, secret = process.env.CRON_SECRET): boolean` (false if secret unset/empty; `timingSafeEqual` on equal-length buffers).
  - `GET /api/cron/scrape` (Vercel cron, all sources) and `POST /api/cron/scrape` `{ sources?: Source[] }` (admin page) → `runScrape` result JSON; 401 if unauthorized; `export const maxDuration = 300`.
  - `GET /api/health` → `readHealth()`; 200 when ok else 503; no auth; response contains no secrets or row data beyond timestamps.

- [ ] **Step 1: Failing tests:** cronAuth: right bearer → true; wrong/missing → false; `CRON_SECRET` unset → false even with header `Bearer ` / `Bearer undefined`. readHealth (inject `now`, mock heartbeat row): last ok 25 h ago → ok; 27 h ago → not ok reason `stale`; never ran → not ok reason `never_ran`; last run errored → not ok reason `last_run_failed`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** `vercel.json`:

```json
{ "crons": [ { "path": "/api/cron/scrape", "schedule": "30 0 * * *" } ] }
```
(00:30 UTC = 06:00 IST. Legacy Cron Jobs: documented on Hobby once/day, sends `Authorization: Bearer $CRON_SECRET`. Vercel Schedules — needed for the hourly tick — is adopted in phase 1, where its auth for `path` targets must be verified first.)
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(ops): cron scrape route, health endpoint, vercel cron; drop github cron`

---

### Task 11: Rewire current UI, remove Supabase

**Files:**
- Create: `lib/compat.ts`, `tests/compat.test.ts`
- Modify: `app/page.tsx` (status calls ~L146–170), `app/dashboard/page.tsx` (`loadData`, `handleStatusChange`, `handleChatLinksUpdate`), `components/TrackedHackathonCard.tsx` (fetches L55–78), `components/AddHackathonModal.tsx` (submit ~L128), `app/admin/scrape/page.tsx` (endpoint `/api/cron/scrape`, sources list = 4 sources, label `CRON_SECRET`), `types/index.ts` (add `Stage`)
- Delete: `lib/supabase.ts`, `supabase-schema.sql`, `supabase-new-tables.sql`, `cleanup-seed-data.sql`, `scripts/cleanup-seed.mjs`

**Interfaces:**
- Consumes: Task 7/8 routes and payloads.
- Produces (`lib/compat.ts`):
  - `stageToOldStatus(stage: Stage): 'shortlisted'|'registered'|null` — saved→'shortlisted' (old bookmark), applied→'registered', later stages→null (shown read-only).
  - `oldStatusToStage(s: 'registered'|'shortlisted'): Stage` — inverse.
  - `canToggle(stage: Stage|undefined): boolean` — false for shortlisted/accepted/rejected (never downgrade).
  - `stageToApplicationStatus(stage: Stage): ApplicationStatus` — saved→'shortlisted', applied→'applied', shortlisted→'org_shortlisted', accepted, rejected; and `applicationStatusToStage` inverse.
  - `pipelineToDashboard(p: PipelineResponse): { stats: UserStats; registered: UserHackathonRow[]; shortlisted: UserHackathonRow[]; tracked: UserTrackedHackathon[] }` — non-manual saved/applied rows → old lists; manual listings + any row past `applied` → `tracked` (mapped via `stageToApplicationStatus`).

- [ ] **Step 1: Failing tests** for every mapping above, including round trips and `canToggle`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** compat + edit call sites with the smallest changes: replace `/api/user/status` with `GET /api/me/listings` (build status map via `stageToOldStatus`) and `POST/DELETE /api/me/listings`; skip toggle when `!canToggle`; dashboard uses `pipelineToDashboard`; chat links → `PATCH /api/me/listings/[id]`; tracked card PATCH/DELETE → `/api/me/manual-listing/[id]` for manual rows (`PATCH /api/me/listings/[id]` for stage on scraped rows); modal POST → `/api/me/manual-listing`.
- [ ] **Step 4: Verify**

```bash
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
grep -rn "supabase" app components lib hooks types   # expect no matches
```
All pass / no matches.
- [ ] **Step 5: Smoke run** `npm run dev`, trigger `curl -X POST localhost:3000/api/cron/scrape -H "Authorization: Bearer <CRON_SECRET from .env.local>"` (don't echo the secret), open `/`, confirm listings render, sign in with an allowlisted Google account, bookmark one, see it on `/dashboard`, add a manual hackathon. `GET /api/health` → 200.
- [ ] **Step 6: Commit** `refactor(ui): rewire to new api; remove supabase`

---

### Task 12: Docs, env, status

**Files:**
- Rewrite: `README.md`
- Modify: `STATUS.md`, `.env.example`
- Create: `docs/ops/deploy-checklist.md`

- [ ] **Step 1:** README: what it is (personal), real sources (Unstop, Devfolio, Devpost, HackerEarth), setup (Neon via `neon init`, `.env.local` names, `npm run db:migrate`), commands (`dev`, `test`, `db:generate`, `db:migrate`, `capture-fixtures`), cron + health, phase roadmap link to spec.
- [ ] **Step 2:** `docs/ops/deploy-checklist.md` — owner steps: Vercel env vars (`DATABASE_URL`, `AUTH_SECRET` via `npx auth secret`, `AUTH_GOOGLE_ID/SECRET`, `CRON_SECRET`, `ALLOWED_EMAILS`); Google OAuth redirect `https://<vercel-domain>/api/auth/callback/google`; cron-job.org job: GET `https://<domain>/api/health` hourly, notify on failure to owner email; first manual scrape via admin page.
- [ ] **Step 3:** STATUS.md updated (phase 0 done, next = phase 1 plan).
- [ ] **Step 4: Commit** `docs: readme, deploy checklist, status`
