# HackathonHub

## Goal
Personal hackathon tracker: listings, problem-statement analysis, past winners, application updates and reminders.

## Done
- 2026-12-07: Phase 0 backend base on branch phase0-backend: Neon+Drizzle schema, 4 scrapers, scrape job (change detection + heartbeat), Auth.js allowlist, /api/listings + legacy /api/hackathons, pipeline API /api/me/*, SSRF-safe fetch-url, cron + health.
- 2026-12-07: Docs: README, docs/ops/deploy-checklist.md, .env.example.
- 2026-12-07: Neon linked (project purple-haze-80311190, branch production, Singapore); backend spec v2 approved.

## In progress
- UI rewire to new API (Task 11) in a separate worktree; final whole-branch review pending.

## Next
1. Final whole-branch review.
2. Merge phase0-backend to master (owner).
3. Deploy per docs/ops/deploy-checklist.md.
4. Write phase 1 plan (rounds + reminders; Vercel Schedules hourly tick).

## Blockers
- Google OAuth client credentials (AUTH_GOOGLE_ID/SECRET) not created.
- Vercel env vars not set; cron-job.org account for /api/health monitor.
- Decision: Unstop returns 403 (excluded by default).

## Notes
- Run: npm run dev | npm test | npm run lint | npm run db:migrate | npm run capture-fixtures.
- Integration tests need TEST_DATABASE_URL (separate Neon branch, never prod).
- Spec: docs/superpowers/specs/2026-12-07-backend-neon-drizzle-design.md; plan: docs/superpowers/plans/2026-12-07-phase0-backend-base.md.
- Next.js 16.2: read node_modules/next/dist/docs/ before writing Next code.
- Worktree gotcha: before removing a git worktree whose node_modules is a junction, run `cmd /c rmdir <wt>\node_modules` first.
