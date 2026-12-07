# HackathonHub

## Goal
Personal hackathon tracker: listings, problem-statement analysis, past winners, application updates and reminders.

## Done
- 2026-12-07: Final whole-branch review (Opus) done; 10 fixes applied (0-row source = failure, SCRAPE_SOURCES fallback, prod-safe int tests, raw manual URLs, no stage downgrade, email_verified sign-in, Devpost end-of-day dates). 162 tests, tsc, build pass. Smoke: real scrape stored 84 listings, health 200.
- 2026-12-07: UI rewired to new API, Supabase removed.
- 2026-12-07: Phase 0 backend base on branch phase0-backend: Neon+Drizzle schema, 4 scrapers, scrape job (change detection + heartbeat), Auth.js allowlist, /api/listings + legacy /api/hackathons, pipeline API /api/me/*, SSRF-safe fetch-url, cron + health.
- 2026-12-07: Docs: README, docs/ops/deploy-checklist.md, .env.example.
- 2026-12-07: Neon linked (branch production, Singapore); backend spec v2 approved.

## In progress
- Phase 0 merged to master (local, not pushed). Next: push + deploy.

## Next
1. Push master to GitHub (owner).
2. Deploy per docs/ops/deploy-checklist.md.
3. Write phase 1 plan (rounds + reminders; Vercel Schedules hourly tick).

## Blockers
- Vercel prod env set (DB, AUTH_SECRET, CRON_SECRET, ALLOWED_EMAILS); Google sign-in reuses old GOOGLE_CLIENT_* — verify after deploy; old Supabase/SCRAPE_SECRET/NEXTAUTH_* vars still in Vercel (owner to delete).
- Vercel env vars not set; cron-job.org account for /api/health monitor.
- Decision: Unstop returns 403 (excluded by default).
- Lint: 6 pre-existing UI errors (set-state-in-effect etc.) — fix in phase 5 UI redesign.

## Notes
- Run: npm run dev | npm test | npm run lint | npm run db:migrate | npm run capture-fixtures.
- Integration tests need TEST_DATABASE_URL (separate Neon branch, never prod).
- Spec: docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md; plan: docs/superpowers/plans/2026-12-07-phase0-backend-base.md.
- Next.js 16.2: read node_modules/next/dist/docs/ before writing Next code.
- Worktree gotcha: before removing a git worktree whose node_modules is a junction, run `cmd /c rmdir <wt>\node_modules` first.
