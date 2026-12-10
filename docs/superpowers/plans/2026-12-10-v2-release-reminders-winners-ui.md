# HackathonHub v2 release — reminders, past winners, new UI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the owner's full flow on top of phase 0: discover hackathon → see its timeline and similar past winners (HackVault) → track it → get reminded of deadlines, rounds and results (web push + optional email + in-app inbox) — in a redesigned UI.

**Architecture:** Three tracks. **A (spec phases 1+2):** milestones derived from listing dates and user input, an hourly `tick` that queues reminders and change alerts into a `notifications` outbox and sends them through push/email/inbox senders. **B (spec phase 3):** one-time HackVault import into `past_projects`, keyword+tag matching precomputed into `ps_matches`, browse/match APIs. **C (spec phase 5):** new App Router UI (shell + Discover, Hackathon detail, Tracker, Winners, Inbox, Settings) consuming A and B; old UI removed. A and B run in parallel worktrees; C starts after A1+B1 schemas merge (C1 shell can start immediately).

**Tech Stack:** Next.js 16.2 App Router, Neon + Drizzle (neon-http), Auth.js v5, zod 4, vitest 4, Tailwind 4, lucide-react, framer-motion; new deps: `web-push`, `resend` (spec Stack).

**Spec:** docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md (Data model, Jobs 2/3/5, Never-silent-stop, Sources & winners → `vault`, API, Phases 1/2/3/5). Phase 0 code is on master.

## Global Constraints

- Personal single-owner app; every `/api/me/*` and new user route requires `requireUserId()` (session) or a nofi bearer token (A7) and filters by user.
- neon-http: no interactive transactions → `db.batch()` + app-generated UUIDs; claims via a single `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED LIMIT 200) RETURNING`.
- Reminder dedupe key: `rem:{user}:{milestone}:{epoch(due_at)}:{offset}:{channel}`. Change key: `chg:{listing_change_id}:{user}:{channel}`. `notifications.dedupe_key` unique; inserts use `on conflict (dedupe_key) do nothing`.
- Default prefs: `tz` Asia/Kolkata, `offsets_min` {4320,1440,180}, `push` true, `email` false, `email_mode` important, `digest_hour` 8, quiet hours null.
- Tick window `[now-60min, now+60min]`; after downtime only the tightest window per milestone is queued; skip a queued reminder if the milestone's `due_at` changed since queueing; quiet hours → defer `send_after`; reset rows stuck in `sending` > 10 min. Results milestones: "results tomorrow" at due−1 d and "results out" at due (12 h grace).
- `/api/health`: `tick` stale > 2 h is unhealthy (once a tick has ever run); scrape > 26 h (existing).
- Push: delete subscription on 404/410; `fail_count`++ on other errors. Email via Resend with idempotency key = `dedupe_key`; email only if `prefs.email` and `RESEND_API_KEY` set.
- Winners copy: **"Similar past winners"** with a match score — never "same problem statement". Link-first: title, tagline, team, place/prize, tags + project/GitHub/demo/video links. Never scrape long write-ups.
- Vault import: flag 98 suspect 1sts (`suspect_place`), drop 7 dupes, normalize company names, parse `hackathon_dates` — port rules from `../hackvault/app.py` / `ANALYSIS.md`.
- Hourly tick caller: **cron-job.org** GET `/api/cron/tick` with `Authorization: Bearer $CRON_SECRET` hourly (Hobby cron is daily-only; Vercel Schedules path auth undocumented). Daily jobs stay in `vercel.json`.
- Dates stored UTC, displayed in `prefs.tz` (default IST). No secrets/PII in API responses or logs.
- Next 16: route `params` are Promises; read `node_modules/next/dist/docs/` before writing Next code; no middleware.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Int tests: `*.int.test.ts`, TEST_DATABASE_URL only, prod-URL guard.

## Review Focus

1. Deadline moved after a reminder was queued → the stale reminder is skipped and a fresh one (new epoch key) is queued; owner gets exactly one correct reminder. (A4 test)
2. Tick down for 6 h then resumes → per milestone only the tightest offset window fires, no burst of 3 stale reminders. (A4 test)
3. Quiet hours spanning midnight (22:00–07:00 IST) → reminders due in that span are deferred to 07:00 IST, not dropped and not sent at 23:00. (A4 test)
4. Expired push subscription (404/410) → row deleted, notification still lands in the inbox, tick returns ok. (A5 test)
5. Listing with no tags, no description and a one-word title → winners panel shows an empty state, `/api/listings/[id]/winners` returns `[]`, never 500. (B2 test)

---

## Track A — Reminders, rounds, change alerts (spec phases 1+2)

### Task A1: Schema for milestones, prefs, push, notifications, tokens

**Files:** Modify `lib/db/schema.ts`; Create `drizzle/0001_*.sql` (via `npm run db:generate`), `tests/db/schemaA.int.test.ts`
**Interfaces — Produces:** tables `milestones`, `userMilestoneDone` (pk user_id, milestone_id), `notificationPrefs`, `pushSubscriptions`, `notifications`, `apiTokens`; enums `milestoneKind` (registration|submission|round|results|other), `milestoneOrigin` (scraped|ai|user), `notifType` (reminder|deadline_changed|new_round|results|digest), `notifChannel` (push|email|inbox), `notifStatus` (pending|sending|sent|failed|skipped). Columns exactly as spec Data model; `notifications` adds `due_at_snapshot timestamptz null` (for the skip-if-moved rule). `listing_changes.milestone_id` FK added.
- [ ] Step 1: int test inserts one row per new table, asserts unique `notifications.dedupe_key` rejects a duplicate and unique (`listing_id`,`external_key`) on shared milestones.
- [ ] Step 2: run → FAIL. Step 3: schema + generate migration; apply to TEST then prod branch (`npm run db:migrate`). Step 4: PASS. Step 5: commit `feat(db): milestones, notifications, prefs, push, tokens`.

### Task A2: Shared milestones from listing dates + change detection

**Files:** Create `lib/milestones/derive.ts`, `tests/milestones/derive.test.ts`; Modify `lib/jobs/upsert.ts`, `tests/jobs/upsert.int.test.ts`
**Interfaces — Consumes:** A1 tables, `upsertListings`. **Produces:** `deriveMilestones(l: Listing): NewMilestone[]` — registration_deadline→`registration` (external_key `reg`), ends_at→`submission` (`sub`), Devfolio/Devpost winners date if present→`results` (`res`); all `origin='scraped'`, `user_id=null`. Upsert syncs them (insert / update `due_at`) in the same batch group as the listing; a moved `due_at` (≥5 min) writes `listing_changes{kind:'deadline_moved', milestone_id}`; first appearance of a `res` milestone or `winners_announced` false→true writes `results_posted`.
- [ ] Step 1: unit tests for deriveMilestones (null dates → none; all three). Int tests: second upsert with deadline +2 d updates the milestone and writes one `deadline_moved` with milestone_id; winners flag flip writes `results_posted`.
- [ ] Steps 2–5: FAIL → implement → PASS → commit `feat(milestones): derive shared milestones, deadline/results changes`.

### Task A3: Private milestones + per-user done API

**Files:** Create `app/api/me/listings/[id]/milestones/route.ts` (GET, POST), `app/api/me/milestones/[mid]/route.ts` (PATCH, DELETE), `lib/milestones/queries.ts`, `tests/milestones/api.int.test.ts`
**Interfaces — Produces:** `listMilestones(userId, listingId)` → shared + user's own, each `{id,kind,name,dueAt,tz,isEstimated,origin,shared:boolean,done:boolean}` sorted by dueAt; POST body `{kind,name,dueAt (ISO offset),tz?}` creates `origin='user'`; PATCH `{done?:boolean, name?, dueAt?}` — shared milestones accept only `done` (via `userMilestoneDone`); DELETE only own. 404 for other users' rows.
- [ ] TDD as usual; tests: other user's milestone → 404; PATCH name on shared → 400; done toggles. Commit `feat(api): user milestones`.

### Task A4: Reminder engine (pure) + tick job

**Files:** Create `lib/notify/plan.ts`, `lib/notify/tick.ts`, `app/api/cron/tick/route.ts`, `tests/notify/plan.test.ts`, `tests/notify/tick.int.test.ts`; Modify `lib/jobs/heartbeat.ts` (+`tick` check), `app/api/health/route.ts`
**Interfaces — Produces:**
- `planReminders(input: { now: Date; milestones: {id; userId; listingId; dueAt: Date; kind}[]; prefs: Prefs; lastTickAt: Date|null }): PlannedNotif[]` — pure; applies offsets, window, tightest-window-after-downtime, results rule, dedupe keys per channel (push if prefs.push, email if prefs.email & mode allows, always inbox).
- `applyQuietHours(sendAfter: Date, prefs): Date`.
- `runTick(deps?: { db?; senders?: Senders; now?: Date }): Promise<{queued:number; sent:number; failed:number; skipped:number}>` — queue reminders (user_listings stage saved|applied|shortlisted, not muted), queue change alerts (A6), reset stuck `sending`, claim ≤200 due rows, send via `senders`, mark sent/failed/skipped; `beat('tick', …)`.
- `type Senders = { push(sub, n): Promise<'ok'|'gone'|'error'>; email(to, n): Promise<'ok'|'error'> }` (A5 provides real ones; tests use fakes).
- Route: GET/POST Bearer `CRON_SECRET` (`isCronAuthorized`), `maxDuration = 60`.
- [ ] Step 1: unit tests: Review Focus 1, 2, 3; offsets {4320,1440,180} produce 3 keys over time; results milestone → "results tomorrow" at −1 d and "results out" at due; dedupe key exact format. Int test: two consecutive ticks → no duplicate rows; fake sender called once per channel; health includes `tick`.
- [ ] Steps 2–5: FAIL → implement → PASS → commit `feat(notify): reminder planner and hourly tick`.

### Task A5: Push, email, inbox senders + prefs + PWA

**Files:** Create `lib/notify/senders.ts`, `app/api/me/notification-prefs/route.ts` (GET/PUT), `app/api/me/push-subscriptions/route.ts` (POST/DELETE), `app/api/me/push/test/route.ts` (POST), `app/api/me/notifications/route.ts` (GET `?unread=1&limit`, PATCH `{ids:string[], read:true}`), `public/sw.js`, `app/manifest.ts`, `tests/notify/senders.test.ts`, `tests/notify/api.int.test.ts`; `npm i web-push resend`
**Interfaces — Produces:** `realSenders(): Senders` (web-push with VAPID_*; Resend with `EMAIL_FROM`, idempotencyKey = dedupe_key); `getPrefs(userId)` (defaults when no row); `sw.js` shows notification `{title, body, url}` and focuses/opens `url` on click.
- [ ] Tests: 404/410 → `'gone'` → subscription deleted, inbox row still created (Review Focus 4); missing VAPID keys → push skipped with status `skipped`, not thrown; prefs PUT validates offsets (1..20160 min, ≤5 values). Commit `feat(notify): push/email senders, prefs, inbox, PWA`.

### Task A6: Change alerts

**Files:** Modify `lib/notify/tick.ts`; Create `lib/notify/changes.ts`, `tests/notify/changes.int.test.ts`
**Interfaces — Produces:** `queueChangeAlerts(db, since: Date)` — for each new `listing_changes` row (detected_at > last tick), every user tracking that listing (not muted) gets `type` deadline_changed|new_round|results with key `chg:{change}:{user}:{channel}`; body names old→new date in user tz.
- [ ] Test: deadline_moved for a tracked listing → one inbox + one push row per tracking user; untracked user gets none; rerun → no duplicates. Commit `feat(notify): change alerts`.

### Task A7: nofi tokens

**Files:** Create `lib/auth/tokens.ts`, `app/api/me/tokens/route.ts` (GET/POST/DELETE); Modify `lib/auth/require.ts`; Test `tests/auth/tokens.int.test.ts`
**Interfaces — Produces:** POST `{name}` → `{id, token}` (token shown once, stored as sha256 hash); `requireUserId(req?)` also accepts `Authorization: Bearer hh_<token>` and updates `last_used_at`; GET lists `{id,name,lastUsedAt}` only.
- [ ] Tests: valid token authorizes GET /api/me/listings; revoked → 401; hash never returned. Commit `feat(auth): personal access tokens for nofi`.

---

## Track B — HackVault past winners (spec phase 3)

### Task B1: past_projects schema + Vault import

**Files:** Modify `lib/db/schema.ts`; Create migration, `lib/vault/clean.ts`, `scripts/seed-vault.ts` (`npm run db:seed-vault`), `tests/vault/clean.test.ts`
**Interfaces — Produces:** tables `pastProjects` (spec columns; `uid` unique; generated `search` tsvector over title, tagline, hackathon_name, company, tags, themes, domain) and `psMatches` (listing_id, problem_statement_id null, past_project_id, score real, rank int, why null; unique (listing_id, past_project_id)). `cleanVaultRecord(raw): NewPastProject | null`, `cleanVault(raws): {rows; dropped: number; suspect: number}`. Seed is idempotent (`on conflict (uid) do update`).
- [ ] Step 1: tests on fixture records copied from `../hackvault/data/projects_seed.json`: suspect-1st rule matches app.py, dupes dropped, company normalized, dates parsed; full file → 3,176 rows, 98 suspect (verify counts against ANALYSIS.md; if they differ, the report states why).
- [ ] Steps 2–5 + run seed on TEST and prod. Commit `feat(vault): past_projects + HackVault import`.

### Task B2: Similar-winner matching

**Files:** Create `lib/vault/match.ts`, `tests/vault/match.int.test.ts`, `tests/vault/score.test.ts`; Modify `lib/jobs/scrape.ts` (after upsert: `computeMatchesForPending(limit=50)`)
**Interfaces — Produces:** `scoreProject(q: {terms: string[]; tags: string[]; domains: string[]}, p): number` (pure: FTS rank × 1 + tag/theme/domain overlap × 0.5 each + place bonus 1st 0.3 / 2nd 0.2 / 3rd 0.1, `suspect_place` gets no bonus); `matchText(text: string, tags?: string[], limit=12): Promise<Match[]>` (websearch_to_tsquery over `search`, rescored, top N); `computeMatches(listingId)` writes top 12 into `ps_matches` (replace); `computeMatchesForPending(limit)` = listings with no matches or `content_hash` changed since last match.
- [ ] Tests: Review Focus 5; AI-health listing ranks a health/AI winner above an unrelated one; suspect 1st gets no place bonus; rerun replaces not duplicates. Commit `feat(vault): similar past winners matching`.

### Task B3: Listing detail, winners, projects, match APIs

**Files:** Create `app/api/listings/[id]/route.ts`, `app/api/listings/[id]/winners/route.ts`, `app/api/projects/route.ts`, `app/api/projects/[uid]/route.ts`, `app/api/match/route.ts`, `lib/vault/queries.ts`, tests under `tests/vault/`
**Interfaces — Produces:** `GET /api/listings/[id]` → `{listing (explicit columns, no search/contentHash/createdBy), milestones (shared), tracked: {stage}|null}`; manual rows only for creator, else 404. `GET /api/listings/[id]/winners` → `{items: WinnerCard[]}` where `WinnerCard = {uid,title,tagline,hackathonName,company,year,place,prizeLabel,suspectPlace,tags,team,links:{project,github,demo,video},score}`. `GET /api/projects` (`search, domain, tag, company, year, place, page, limit≤50`) → `{items: WinnerCard[], total}`. `GET /api/projects/[uid]`. `POST /api/match` `{text (20..5000 chars), tags?}` session required, max 10/day/user (count in a small `match_requests` table or in-memory per instance — use table) → `{items: WinnerCard[]}`.
- [ ] Tests: unknown id → 404; other user's manual listing → 404; projects filter by company+year; match 11th call → 429. Commit `feat(api): listing detail, winners, projects, match`.

---

## Track C — UI/UX redesign (spec phase 5)

**Design direction (Claude's call, owner may redirect after C1 screenshots):** dark-first, calm dashboard. Left sidebar (collapses to bottom tab bar on mobile): **Discover · Tracker · Winners · Inbox · Settings**. Neutral zinc surfaces, one accent (violet) for actions, semantic colors only for urgency (red < 24 h, amber < 3 d). Inter/Geist sans, 14 px base, generous spacing, no glassmorphism, subtle motion only on state change. Every hackathon shows a **countdown to its next milestone**. Empty, loading (skeleton) and error states for every list.

### Task C1: Design system + app shell

**Files:** Modify `app/globals.css`, `app/layout.tsx`; Create `components/ui/{Button,Badge,Card,Input,Select,Tabs,Skeleton,EmptyState,Countdown}.tsx`, `components/shell/{Sidebar,MobileNav,UserMenu}.tsx`, `lib/time/format.ts` (`formatInTz`, `relativeCountdown(due, now)` → `"2d 4h"`/`"overdue"`), `tests/time/format.test.ts`
- [ ] Tests for `relativeCountdown` and urgency (`urgency(due, now): 'red'|'amber'|'none'`). Shell renders on all routes; signed-out users see Discover + Winners only, others prompt sign-in. Commit `feat(ui): design system and app shell`.
- [ ] **Checkpoint (controller):** screenshot Discover-shell + one card variant to the owner before C2–C6 proceed.

### Task C2: Discover (`/`)

**Files:** Replace `app/page.tsx`; Create `components/discover/{ListingCard,Filters,ListingGrid}.tsx`
- Search (debounced 300 ms, URL-synced `?q=&mode=&source=&sort=&page=`), filters (mode, source, domain/tag, deadline window), sort (deadline, prize, newest). Card: title, organizer, source badge, mode, prize, tags (max 3), countdown to next milestone, **Track** toggle (saved) → `/api/me/listings`. Click → `/h/[id]`.
- [ ] Verify in browser: filters change URL and results; Track persists after reload. Commit `feat(ui): discover page`.

### Task C3: Hackathon detail (`/h/[id]`)

**Files:** Create `app/h/[id]/page.tsx`, `components/detail/{Header,Timeline,StageControl,Notes,AddMilestone,WinnersPanel,WinnerCard}.tsx`
- Header (title, organizer, source link, prize, mode, location, tags/domains), **Timeline** (shared + private milestones, countdowns, done checkboxes, "+ add round/deadline"), **StageControl** (saved → applied → shortlisted → accepted/rejected, never auto-downgraded), Notes (autosave on 0.4 s pause + blur — the Vault notes-loss bug must not recur), chat links, mute toggle. **Similar past winners** panel: WinnerCards with score bar, place badge (suspect places shown as "listed 1st" muted), link buttons (project/GitHub/demo/video), empty state.
- [ ] Verify: add private round → appears in timeline and in tracker; notes survive immediate navigation away. Commit `feat(ui): hackathon detail with timeline and similar winners`.

### Task C4: Tracker (`/tracker`)

**Files:** Create `app/tracker/page.tsx`, `components/tracker/{StageBoard,UpcomingList,AddManualDialog}.tsx`
- Two views (Tabs): **Upcoming** (all milestones of tracked listings next 14 days, grouped by day, urgency colors) and **Board** (columns per stage, cards with next-milestone countdown; move stage via menu, not drag-only). Manual hackathon dialog → `/api/me/manual-listing`. Stats strip (counts per stage).
- [ ] Verify with seeded data. Commit `feat(ui): tracker`.

### Task C5: Winners (`/winners`) + Match

**Files:** Create `app/winners/page.tsx`, `components/winners/{WinnerFilters,WinnerGrid,WinnerDrawer,MatchBox}.tsx`
- Browse 3,176 winners: search + filters (domain, tag, company, year, place), paginated grid of WinnerCards, drawer with full detail + links. **Match** box: paste a brief or problem statement → similar past winners (signed-in only, shows remaining daily uses).
- [ ] Verify: company filter + search; match returns results. Commit `feat(ui): winners browse and match`.

### Task C6: Inbox (`/inbox`) + Settings (`/settings`)

**Files:** Create `app/inbox/page.tsx`, `app/settings/page.tsx`, `components/settings/{NotificationPrefs,PushToggle,TokenManager}.tsx`, `lib/push/client.ts` (`subscribePush(): Promise<'ok'|'denied'|'unsupported'>`)
- Inbox: notifications list (unread bold, mark read, click → `url`), unread badge in sidebar. Settings: enable push (registers `/sw.js`, subscribes with `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, iOS "Add to Home Screen" hint), send test push, email toggle + mode, reminder offsets (chips: 3 d, 1 d, 3 h, custom), quiet hours, timezone; nofi tokens (create shows token once, copy button; revoke).
- [ ] Verify: test push arrives in the browser; offsets save and reload. Commit `feat(ui): inbox and settings`.

### Task C7: Remove old UI, responsive + lint clean

**Files:** Delete `app/dashboard/`, old `components/*` not used by new UI, `lib/compat.ts` + its test, `app/api/hackathons/route.ts` (legacy shape, only if nothing uses it); Modify `app/admin/scrape/page.tsx` (restyle in new system, "blocked (HTTP 403)" note on Unstop)
- [ ] Verify: `npm run lint` 0 errors (the 6 pre-existing errors disappear with the old UI), `npx tsc --noEmit`, `npm run build`, `npx vitest run`; mobile 375 px screenshots of all 5 pages; no horizontal scroll. Commit `refactor(ui): remove legacy UI`.

---

### Task D1: Ops, docs, deploy

**Files:** Modify `vercel.json` (keep daily scrape), `.env.example` (move VAPID_*, RESEND_API_KEY, EMAIL_FROM, OWNER_EMAIL to Required-for-notifications; add NEXT_PUBLIC_VAPID_PUBLIC_KEY), `docs/ops/deploy-checklist.md` (generate VAPID keys `npx web-push generate-vapid-keys`; Resend domain/API key; cron-job.org: hourly GET `/api/cron/tick` with Bearer header + hourly `/api/health` monitor; `npm run db:seed-vault` once on prod), `README.md`, `STATUS.md`
- [ ] Commit `docs: v2 release ops`.

## Execution order

- Wave 1 (parallel worktrees): A1, B1, C1.
- Wave 2: A2, A3, B2 (after B1), C2 (after C1 checkpoint).
- Wave 3: A4 → A5 → A6, A7; B3; C3 (needs B3 + A3), C4 (needs A3).
- Wave 4: C5 (needs B3), C6 (needs A5, A7), then C7, D1, final review.
- Deferred (next release): spec job 2 `refresh` (re-fetch tracked listings by id after they drop out of search; Unstop is 403 anyway — until then, closed listings keep their last dates and the owner adds/edits rounds as private milestones), email daily digest (`email_mode=digest`; this release sends `important` emails only), Devfolio/Devpost winners scrapers, user-submitted winner links, AI analysis (phase 4), tech events (phase 6).
