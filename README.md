# HackathonHub

A personal, private hackathon tracker for a single owner: listings from several platforms, a personal application pipeline, and (in later phases) problem-statement analysis, past winners, and reminders. Sign-in is restricted to an allowlist of emails (`ALLOWED_EMAILS`) via Google (Auth.js v5, JWT sessions).

## Sources

Scraped by default: **Devpost**, **HackerEarth**, **Devfolio**.

**Unstop** currently returns HTTP 403 to our identifying User-Agent. We deliberately do not spoof a browser, so Unstop is excluded from default runs. Enable it only if it starts working, via `SCRAPE_SOURCES=unstop,devpost,hackerearth,devfolio` or a `sources` list in the manual POST body.

## Stack

Next.js 16.2 (App Router, TypeScript), Neon Postgres + Drizzle (neon-http), Auth.js v5, Tailwind v4, vitest.

## Setup

1. Create a Neon project (`neon init` or the Neon console). Make a separate Neon branch for tests.
2. Copy `.env.example` to `.env.local` and fill in the values (never commit it). `DATABASE_URL_UNPOOLED` (direct, non-pooled connection string) is required: `db:migrate` reads only that.
3. `npm ci`
4. `npm run db:migrate`
5. `npm run dev`

Integration tests (`*.int.test.ts`) need `TEST_DATABASE_URL` pointing at a separate Neon branch, never production. They are skipped when it is unset.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | vitest run |
| `npm run lint` | ESLint |
| `npm run db:generate` | Generate a Drizzle migration from schema changes |
| `npm run db:migrate` | Apply migrations (uses `DATABASE_URL_UNPOOLED` only, see `drizzle.config.ts`) |
| `npm run capture-fixtures` | Refresh scraper HTML/JSON fixtures |

## Cron and health

- `vercel.json` schedules a daily run at 00:30 UTC (06:00 IST): `GET /api/cron/scrape` with `Authorization: Bearer $CRON_SECRET`.
- Manual run: `POST /api/cron/scrape` with the same header and an optional JSON body `{ "sources": ["devpost"] }`.
- `GET /api/health` returns 200 when healthy, 503 otherwise, with reason codes: `never_ran`, `last_run_failed`, `stale` (no successful run in over 26h), `db_unreachable`.
- Phase 1 will move to Vercel Schedules for an hourly tick.

## API (phase 0)

`/api/listings` (and legacy `/api/hackathons`), pipeline API under `/api/me/*`, SSRF-safe `/api/hackathons/fetch-url`.

## Roadmap

Spec and plan: `docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md`, `docs/superpowers/plans/`. Phases: 0 backend base, 1 rounds and reminders, 2 change alerts, 3 past winners, 4 AI analysis, 5 UI redesign, 6 tech events.

Deployment steps: `docs/ops/deploy-checklist.md`.
