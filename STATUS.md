# HackathonHub

## Goal
Personal, private app: see only the valuable hackathons and tech events, apply in time, get notified, track builds, learn from past winners.

## Done
- 2026-12-23: Past winners verified and extended: 3,711 rows (569 wins confirmed on announcements, 2,713 project-checked, 429 unconfirmed), 534 new. Reader page `/winners/[uid]`, search + read inside `/h/[id]`.
- 2026-12-23: Topics read from listing text (Unstop has no tags), faster matching, HTML entities decoded, About text keeps paragraphs.
- 2026-12-23: Departures-board redesign, installable phone app, reminders, GitHub Actions hourly tick, docs.
- 2026-12-22: AI review (Groq), push/email notifications, build reports from Claude Code (`scripts/hub-report.mjs`).
- 2026-12-22: Nine sources, value rules, watchlist, Chennai/Bangalore/Hyderabad events.
- 2026-12-07: v1 deployed to https://hackathon-hub-ten.vercel.app (old version, still live).

## In progress
- none (branch `v2-release`, local commits only, never pushed)

## Next
1. After owner says yes: push `v2-release`, migrate production (0001 to 0004), `npm run db:seed-vault -- --prod`, deploy. Steps: docs/ops/deploy-checklist.md.
2. Add keys, then check AI review, push and email for real, and install on the phone.
3. Optional: put the new winners into the desktop vault (`../hackvault`).

## Blockers
- Owner approval for push, production database and deploy.
- Owner: Groq key; VAPID keys, optional Resend key in Vercel; GitHub secrets APP_URL and CRON_SECRET; Android or iPhone?

## Notes
- Run: `npm run dev:local` (local Postgres in Docker, needs `hackhub-dev-pg` on 55433) | `npm test` | `npm run lint` | `npm run build`. New migrations are not applied to an existing hh_dev: use `-- --reset`.
- `npm run test:neon` runs on the Neon test branch; slow.
- Vault data: `../hackvault/data/projects_seed.json` (never edited) + `data/announced-winners.txt` (hand-kept) -> `scripts/check-vault.ts`, `scripts/build-winners.ts` -> `data/winners-added.json`, `data/vault-checks.json` -> `scripts/seed-vault.ts`.
- Devpost gallery and project pages refuse programs (Cloudflare). Do not work around it; its JSON API is fine. Devfolio forbids bulk collection.
- Next.js 16.2: read node_modules/next/dist/docs/ before writing Next code.
- Before removing a worktree in ../wt: `cmd /c rmdir <wt>\node_modules` first.
