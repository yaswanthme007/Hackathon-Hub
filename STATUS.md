# HackathonHub

## Goal
Personal hackathon tracker: listings, problem-statement analysis, past winners, application updates and reminders.

## Done
- 2026-12-10: v2 C1 design system + app shell (branch c1-wt): tokens in app/globals.css, components/ui/*, components/shell/* (sidebar/mobile tabs/user menu), lib/time/format.ts, placeholder /tracker /winners /inbox /settings, dev-only /dev/ui kit.
- 2026-12-07: Deployed to https://hackathon-hub-ten.vercel.app (pushed master a91fc91). Vercel prod env set incl. new Google OAuth client (AUTH_GOOGLE_*). Prod smoke: health 200, listings 200, /api/me 401, cron 401 w/o auth.
- 2026-12-07: Final whole-branch review (Opus) done; 10 fixes applied (0-row source = failure, SCRAPE_SOURCES fallback, prod-safe int tests, raw manual URLs, no stage downgrade, email_verified sign-in, Devpost end-of-day dates). 162 tests, tsc, build pass. Smoke: real scrape stored 84 listings, health 200.
- 2026-12-07: UI rewired to new API, Supabase removed.
- 2026-12-07: Phase 0 backend base on branch phase0-backend: Neon+Drizzle schema, 4 scrapers, scrape job (change detection + heartbeat), Auth.js allowlist, /api/listings + legacy /api/hackathons, pipeline API /api/me/*, SSRF-safe fetch-url, cron + health.
- 2026-12-07: Docs: README, docs/ops/deploy-checklist.md, .env.example.
- 2026-12-07: Neon linked (branch production, Singapore); backend spec v2 approved.

## In progress
- none

## Next
1. Owner: sign in on prod to confirm Google login; trigger first scrape at /admin/scrape.
2. Owner: cron-job.org hourly check of /api/health; delete old Vercel vars (Supabase*, SCRAPE_SECRET, NEXTAUTH_*, GOOGLE_CLIENT_*).
3. Write phase 1 plan (rounds + reminders; Vercel Schedules hourly tick).

## Blockers
- cron-job.org account (owner).
- Decision: Unstop returns 403 (excluded by default).
- Lint: 6 pre-existing UI errors — fix in phase 5 UI redesign.

## Notes
- Run: npm run dev | npm test | npm run lint | npm run db:migrate | npm run capture-fixtures.
- Integration tests need TEST_DATABASE_URL (separate Neon branch, never prod).
- Spec: docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md; plan: docs/superpowers/plans/2026-12-07-phase0-backend-base.md.
- Next.js 16.2: read node_modules/next/dist/docs/ before writing Next code.
- UI: tokens = CSS vars `--hh-*` mapped to Tailwind (bg-surface, text-fg-muted, rounded-card…); dev gallery at /dev/ui. In a worktree, preview with `npx next dev --webpack` (Turbopack rejects the node_modules junction).
- Worktree gotcha: before removing a git worktree whose node_modules is a junction, run `cmd /c rmdir <wt>\node_modules` first.
