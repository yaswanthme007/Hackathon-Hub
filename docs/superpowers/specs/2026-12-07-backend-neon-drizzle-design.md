# HackathonHub v2 — combined product + backend design

Date: 2026-12-07 · Status: v2 approved by owner 2026-12-07
Supersedes v1 of this file (Neon + Drizzle backend only). Research behind it: `../research/2026-12-07-agent-reports.md` (5 analysis agents + owner-proxy critic, fact-checked).
UI/UX redesign is a separate brainstorm after phase 1 ships.

## Intent / why

One place for an Indian student to: find hackathons → understand their domains and problem statements →
study similar past winners (with links to their projects) → track what they applied to → never miss a
deadline, round or result. It merges three of the owner's projects: HackathonHub (listings),
Hackathon Vault (3,183 past winners + matching) and nofi (rounds/results reminders).
Trigger: the old Supabase DB died silently (GitHub cron auto-disabled after 60 days → DB idle → paused).

## Goals

- Backend that never silently stops: Neon Postgres + external dead-man's switch.
- Listings with domains + problem statements extracted by AI (Groq free).
- "Similar past winners" per hackathon / problem statement, from Devpost **and non-Devpost sources**, shown link-first.
- Personal pipeline (saved → applied → shortlisted → accepted/rejected) with rounds/milestones.
- Reminders + update alerts via **Web Push** (default) and **email** (optional, per user).
- nofi keeps working as a desktop client of the same data.

## Non-goals (v1)

- Tech events (later phase, behind a feature flag, once a source is proven).
- Auto-detecting the user's *personal* outcome (shortlisted/accepted) — only visible when logged in on the platform; user marks it.
- Telegram, WhatsApp, ntfy for other users.
- UI redesign (separate project).

## Anti-goals

- Anything that can stop silently: GitHub cron, an unmonitored scheduler, burning Neon compute-hours to suspension.
- Duplicate or spammy notifications.
- Copying other sites' long-form content: winners are shown as title + short tagline + tags + **links** (project page, GitHub, demo, video), never full scraped write-ups.
- One user seeing another user's pipeline, notes, milestones or notification settings.

## Constraints (verified 2026-12-07)

- Next.js 16.2 App Router — read `node_modules/next/dist/docs/` before writing Next code (AGENTS.md).
- Vercel Hobby: **Vercel Schedules** (beta) allow down to every 15 min with fixed 15-min jitter, 5,000 runs/billing period; over-limit runs are skipped silently. Function maxDuration 300 s.
- Neon Free: 1 GB storage, 100 CU-hours/month, scale-to-zero after 5 min. **If CU-hours run out, compute is suspended until next period** → every scheduled job must be cheap and infrequent.
- Groq free tier: rate-limited; analysis runs once per listing and is cached.
- Resend free: 100 emails/day → email is digest/important-only.
- Google sign-in only.
- Devpost ToS bans scraping/copying → accepted risk for personal private use; scrape slowly (see Owner decisions).

## Approaches considered (backend)

| | Approach | Trade-off |
|---|---|---|
| A | Stay on Supabase, fix schema, Vercel Cron | Free tier hard-pauses after 7 idle days |
| **B (picked)** | **Neon + Drizzle + Auth.js + Vercel Schedules + external monitor** | Rewrite data layer; never needs manual unpausing |
| C | Turso (SQLite) | Weak arrays/full-text; poor fit |

Scheduling: 15-min tick rejected (≈70+ CU-h/month → risk of Neon suspension); **hourly tick** picked.
Reminder engine: server is source of truth; nofi is a client (avoids double alerts).

## Owner decisions (2026-12-07)

- **Personal project, private repo, single user (the owner).** Consequences (Claude's calls):
  - Sign-in allowlist: only emails in `ALLOWED_EMAILS` can sign in (Auth.js `signIn` callback); everyone else is rejected. Schema keeps `user_id` columns (cheap, no redesign later).
  - Winners shown in full detail (title, tagline, team, prizes, tags + all links). Devpost ToS risk accepted for personal, low-volume, private use; a slow Devpost winners scraper is allowed back in phase 3 (1 req/2 s, ended hackathons only).
  - Scale/rate-limit concerns dropped (no per-user rate limits beyond a simple guard on `/api/match`; Groq quota is the only budget).
  - Email: per-event emails allowed (100/day is plenty for one user), not just digest.
  - Hourly tick stays (Neon CU-hours are burned by wake-ups, not users).
- Start fresh, no data migration from Supabase.
- Winners: show winner + project links; include winners from outside Devpost.
- Channels v1: Web Push + optional email.
- AI: Groq free tier.
- Tech events: later phase.

## Stack

- `@neondatabase/serverless` (neon-http) + `drizzle-orm` + `drizzle-kit` migrations; `pgvector` extension (phase 4).
- Auth.js v5 (`next-auth@beta`) + `@auth/drizzle-adapter`, Google, JWT sessions. Session exposes adapter `users.id`.
- `zod` on every route. `web-push` (VAPID). `resend` for email. Groq via OpenAI-compatible SDK, server-only key.
- Remove all Supabase packages/files and `.github/workflows/scrape.yml`.
- Vitest for tests.

## Data model (Drizzle)

`listings` — `id` uuid; `kind` enum hackathon|event (event unused until later phase); `source` enum unstop|devfolio|devpost|hackerearth|manual; `external_id`; `url`; `title`, `description`, `image_url`, `organizer`, `prize_text`, `prize_usd` int null; `tags[]`; `domains[]`; `mode` online|offline|hybrid; `location`, `city`, `country`, `timezone` (default Asia/Kolkata); `participants`; `registration_deadline`, `starts_at`, `ends_at`; `winners_announced` bool; `created_by` (manual only); `content_hash`; `analysis_status` pending|done|failed|skipped, `analyzed_at`; `search` tsvector (title, organizer, tags, domains, description); `first_seen_at`, `last_seen_at`, `updated_at`. Unique (`source`,`external_id`). Manual rows visible only to `created_by`.

`milestones` — `id`; `listing_id`; `user_id` null = shared/scraped, set = user's private milestone; `kind` registration|submission|round|results|other; `name`; `due_at` timestamptz (UTC); `tz` for display; `is_estimated` bool; `origin` scraped|ai|user; `external_key` (e.g. Unstop round id); unique (`listing_id`,`external_key`) for shared ones.

`listing_changes` — `listing_id`, `milestone_id` null, `field`, `old`, `new`, `kind` deadline_moved|round_added|results_posted|cancelled, `detected_at`.

`problem_statements` — `id`, `listing_id`, `track`, `title`, `summary` (AI-written, short), `domains[]`, `keywords[]`, `technologies[]`, `hash`; `embedding vector(384)` (phase 4b).

`past_projects` — `id`; `uid` unique; `origin` vault|devfolio|unstop|official|user; `source_url` (project page); `hackathon_name`, `hackathon_url`, `company`, `year`; `place`, `prize_label`, `track`, `category`; `suspect_place` bool (Vault's 98 "first N eligible" fake 1sts) ; `domain`, `themes[]`, `tags[]`, `uses_ai`; `title`, `tagline` (short); `team`, `team_size`; `github`, `demo`, `video`; `search` tsvector; `embedding vector(384)` (phase 4b). Displayed link-first.

`ps_matches` — `listing_id`, `problem_statement_id` null, `past_project_id`, `score`, `rank`, `why` (one AI sentence, optional). Precomputed.

`user_listings` — pk (`user_id`,`listing_id`); `stage` saved|applied|shortlisted|accepted|rejected; `notes`; `chat_links` jsonb; `muted` bool; timestamps.

`notification_prefs` — `user_id` pk; `tz` default Asia/Kolkata; `offsets_min int[]` default {4320,1440,180}; `push` bool default true; `email` bool default false; `email_mode` digest|important; `quiet_start`,`quiet_end`; `digest_hour` default 8.

`push_subscriptions` — `endpoint` unique, `p256dh`, `auth`, `user_id`, `fail_count`, `last_ok_at`. Delete on 404/410.

`notifications` (outbox + in-app inbox) — `id`, `user_id`, `listing_id`, `milestone_id` null, `type` reminder|deadline_changed|new_round|results|digest, `channel` push|email|inbox, `dedupe_key` unique, `title`, `body`, `url`, `send_after`, `status` pending|sending|sent|failed|skipped, `attempts`, `last_error`, `claimed_at`, `sent_at`, `read_at`.
- Reminder key: `rem:{user}:{milestone}:{epoch(due_at)}:{offset}:{channel}` (a moved deadline creates fresh reminders).
- Change key: `chg:{listing_change_id}:{user}:{channel}`.

`api_tokens` — personal access tokens (hashed) for nofi; `user_id`, `name`, `last_used_at`.

`scrape_runs` — `source`/`job`, `started_at`, `finished_at`, `ok`, `count`, `error`.
`heartbeats` — `name` pk (tick, scrape, refresh, analyze), `last_ok_at`, `last_error`, `duration_ms`.

Auth.js tables: `users`, `accounts`, `verification_tokens`.

## Jobs (Vercel Schedules, all secret-protected, all idempotent, each writes `heartbeats`)

1. **`/api/cron/scrape`** daily 06:00 Asia/Kolkata — listings from Unstop, Devfolio, Devpost, HackerEarth (`/chrome-extension/events/`; old v3 API is behind login). Pure scrapers → shared upsert → `content_hash` diff → `listing_changes`. Missing scraped value = unknown, not a change; shifts < 5 min ignored. Cleanup: delete ended non-manual listings > 60 days old with no `user_listings` and no matches.
2. **`/api/cron/refresh`** daily, after scrape — re-fetch **each listing someone applied to / saved** by ID (applied listings drop out of search once registration closes): Unstop `/api/public/competition/{id}` (rounds[], status, result_flag, to_be_announced → shared milestones + results_posted), Devfolio (`reg_ends_at`, `winner_announce_at`, `winner_announced`). Diffs → `listing_changes`.
3. **`/api/cron/tick`** hourly — (a) queue reminders: insert-select from `user_listings` (stage saved/applied/shortlisted, not muted) × milestones (shared + user's own) × `offsets_min`, window `[now-60min, now+60min]`, `on conflict (dedupe_key) do nothing`; after downtime only the tightest window per milestone is queued (nofi rule); (b) queue change alerts from new `listing_changes`; (c) claim with single `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED LIMIT 200) RETURNING`; (d) send; skip if milestone `due_at` changed since queueing; quiet hours → defer; reset rows stuck in `sending` > 10 min. Results milestones: "results tomorrow" (1 d before) + "results out" at due with 12 h grace (from nofi).
4. **`/api/cron/analyze`** daily, after refresh — up to N (≈20) listings with `analysis_status=pending` or changed `content_hash`: fetch page via hardened fetcher → Groq extracts domains, problem statements, rounds/dates (rounds → milestones `origin=ai`, `is_estimated=true` unless explicit) → compute `ps_matches` (phase 4a: FTS + tag/domain/theme overlap + place bonus; 4b: pgvector hybrid). Groq output validated (whitelisted ids, clamped scores, string lists) — port guards from `hackvault/app.py`. On Groq failure/limit → keyword-only fallback, retry next day.
5. **Email digest** — part of hourly tick at each user's `digest_hour`; important-only users get single emails for results/deadline-moved. Resend idempotency key = `dedupe_key`.
- Monthly run estimate: 24×31 tick + ~4×31 daily ≈ 870 runs ≪ 5,000. Neon ≈ 20–30 CU-h/month + user traffic.

## Never-silent-stop (dead-man's switch)

- `GET /api/health` (cheap: one query on `heartbeats`) → 503 if tick > 2 h stale, scrape/refresh/analyze > 26 h stale, or last run errored.
- **cron-job.org** (free, external to Vercel and Neon) polls `/api/health` hourly with failure emails to the owner; also acts as backup caller of `/api/cron/tick` if Schedules is disabled.
- Weekly self-check in tick: if Neon CU-hours used > 70% (Neon API) or Schedules runs > 80%, email the owner.
- nofi also polls `/api/health` and shows a tray alert.

## Sources & winners

- Listings v1: Unstop (allowed by robots `Allow: /api/public/*`), Devfolio (robots allows all), Devpost (listing metadata only), HackerEarth (fixed endpoint). Polite: low volume, identifying UA, backoff.
- Past winners:
  - `vault` — import `hackvault/data/projects_seed.json` once (`scripts/seed-vault.ts`): flag 98 suspect 1sts, normalize company names, drop 7 dupes, parse `hackathon_dates`.
  - `devfolio` — POST `api.devfolio.co/api/search/projects` for ended Devfolio hackathons with prizes → India coverage. Incremental, a few hackathons per analyze run.
  - `unstop` / `official` — when a tracked listing's `winners_announced` flips and winners are public, store winner name + link; plus hand-curated official announcements (Vault's 41 rows).
  - `user` — users can submit a winner link for a hackathon they track.
  - `devpost` — slow winners scraper for ended Devpost hackathons (1 req/2 s), personal use. Vault Devpost rows shown in full.
- UI copy says **"Similar past winners"** with a match score — never "same problem statement".

## API (all zod-validated; `/api/me/*` require session or nofi token and filter by user)

- `GET /api/listings` (`kind`, `mode`, `search`, `tag`, `domain`, `sort`, `deadline`, `page`); `GET /api/hackathons` wrapper (kind=hackathon) keeps current UI working.
- `GET /api/listings/[id]` → listing + shared milestones + problem statements + analysis status.
- `GET /api/listings/[id]/winners` → `ps_matches` joined with `past_projects` (links-first payload).
- `GET /api/projects` (browse winners: search, domain, tag, company, year, place, origin) · `GET /api/projects/[uid]`.
- `POST /api/match` (paste link/brief → similar winners; session required; rate-limited 10/day/user).
- `GET/POST/DELETE /api/me/listings` (pipeline) · `PATCH /api/me/listings/[id]` (stage, notes, chat_links, muted).
- `POST /api/me/manual-listing` (normalize URL → link to existing listing if found, else manual row).
- `GET/POST/PATCH/DELETE /api/me/listings/[id]/milestones` (private milestones; mark shared milestone done per user — `user_milestone_done` join, or reuse notifications skip).
- `GET/PATCH /api/me/notifications` (inbox, mark read) · `GET/PUT /api/me/notification-prefs`.
- `POST/DELETE /api/me/push-subscriptions` · `POST /api/me/push/test`.
- `GET/POST/DELETE /api/me/tokens` (nofi tokens).
- `GET /api/hackathons/fetch-url` hardened: http(s) only, DNS → reject private/loopback/link-local, 1 MB cap, 10 s timeout, re-check on redirect.
- `GET /api/health` · `/api/cron/*` (Bearer `CRON_SECRET`).
- PWA: `manifest.webmanifest` + service worker for Web Push (iOS needs Add to Home Screen; UI explains).

## nofi integration

- nofi gets a personal token; every 15 min it pulls `/api/me/listings?include=milestones` + `/api/me/notifications?unread`, shows toasts and ntfy pushes for the owner, and fires the tight 1 h / 15 min alerts locally from cached milestones (server stays hourly).
- nofi keeps: Claude status, hooks, usage, daily tasks, Kaggle check. Its local hackathon list becomes read-only mirror of the web pipeline.
- Hackathon Vault desktop app: frozen after the import lands (Claude's call; owner can override).

## Phases (each shippable)

0. **Backend base**: Neon schema (all core tables above except embeddings), Auth.js, listings scrape (4 sources incl. HackerEarth fix), pipeline API, current UI rewired, health + heartbeats + cron-job.org monitor, README, STATUS.
1. **Rounds & reminders**: milestones (scraped Unstop rounds via refresh job + user-added), hourly tick, Web Push + PWA, optional email (digest/important), in-app inbox, notification prefs, nofi token API.
2. **Change alerts**: refresh diffs → deadline moved / new round / results posted notifications.
3. **Past winners**: Vault import + Devfolio winners + browse `/projects` + per-listing similar winners (FTS + tags).
4. **AI analysis**: Groq extraction of domains/problem statements/rounds; 4b pgvector hybrid matching.
5. **UI/UX redesign** (separate brainstorm).
6. **Tech events** behind a flag once a source is proven (GDG/Luma/Meetup), reusing listings/milestones/reminders.

## Env

```
DATABASE_URL, DATABASE_URL_UNPOOLED   # Neon (already in .env.local)
AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET
CRON_SECRET
VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
RESEND_API_KEY, EMAIL_FROM
GROQ_API_KEY
OWNER_EMAIL                            # health/quota alerts
ALLOWED_EMAILS                         # comma-separated sign-in allowlist
```

## Testing

- Vitest unit: each scraper's normalize on saved fixtures; date/prize parsing; reminder window + tightest-window rule; dedupe keys; change detection (missing ≠ change, < 5 min ignored); SSRF guard; Groq output validation; Vault import cleaning.
- Integration (Neon branch, skipped without DB URL): tick queue → claim → send (with fake push/email senders), no duplicates across two ticks.
- `npm run build` + `npm run lint` pass.

## Decided during builder check / critic (Claude's calls)

- Manual URL that's already listed → link to existing listing.
- Old UI during gap: bookmark = saved, register = applied; later stages shown read-only, never downgraded.
- neon-http has no interactive transactions → `db.batch()` + app UUIDs; claim via single UPDATE … RETURNING.
- Admin scrape page keeps asking for the secret in the browser (Bearer header, not stored).
- Cutover: everyone signs in again; env names change to `AUTH_*`.
- Shared milestones are read-only to users; users add private ones. No crowd editing in v1.

## Left to the builder

- Drizzle file layout and helper naming; prize parsing heuristics; exact Groq model and prompts; HTML/PDF text extraction approach; FTS weights.
