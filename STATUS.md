# HackathonHub

## Goal
Hackathon aggregator (Unstop, Devpost, HackerEarth) with Google sign-in and a personal application pipeline.

## Done
- 2026-12-07: Neon linked (project purple-haze-80311190, branch production, Singapore). .env.local has DATABASE_URL + DATABASE_URL_UNPOOLED; connection verified (PG 18). Neon CLI + neon-postgres plugin (skills + MCP) installed user-wide.
- 2026-12-07: Analyzed repo; root cause of paused DB = GitHub cron disabled after 60 days inactivity → Supabase idle → paused.
- 2026-12-07: Backend redesign spec written: docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md (Neon + Drizzle + Auth.js v5 + Vercel Cron). Start fresh, no data migration.

## In progress
- Spec v2 APPROVED (personal/private, owner-only sign-in via ALLOWED_EMAILS). Phase 0 plan written: docs/superpowers/plans/2026-12-07-phase0-backend-base.md (12 tasks), awaiting owner review + execution choice. Deps installed (npm ci); nothing built yet.

## Next
1. Execute phase 0 plan on branch phase0-backend.
2. Phases: 0 backend base → 1 rounds+reminders → 2 change alerts → 3 past winners → 4 AI analysis → 5 UI redesign → 6 tech events.

## Blockers
- Owner must set Vercel env (DATABASE_URL, AUTH_SECRET, AUTH_GOOGLE_ID/SECRET, CRON_SECRET), check Google OAuth redirect URI.

## Notes
- Next.js 16.2 — read node_modules/next/dist/docs/ before writing Next code (AGENTS.md).
- Known issues in old code: public write RLS on hackathons, service-role key as scrape secret fallback, SSRF in /api/hackathons/fetch-url, two duplicate tracking tables.
- Dev: npm run dev / build / lint.
