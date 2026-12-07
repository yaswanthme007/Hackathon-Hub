# Agent reports — 2026-12-07 (digest of 5 parallel analysis agents)

Owner's target flow: list hackathons + tech events → analyze domains & problem statements → show past winners for same/similar problem statements with project details → user applies → updates (deadline changes, rounds, round results) + reminders/notifications (like nofi). Merge in Hackathon Vault (../hackvault) and nofi (C:\Users\kbyas\OneDrive\Desktop\Projects\nofi). Base spec: ../specs/2026-12-07-backend-neon-drizzle-design.md.

## A. Hackathon Vault
- Data: hackvault/data/projects_seed.json, 3.35 MB, 3,183 projects, 26 fields (uid, source, company, hackathon, year, hackathon_url, hackathon_dates free text, themes[], category, place, track, prizes, domain(14 values), uses_ai, project, tagline, team, team_size, tags[], url, github, demo, video). No long description.
- Origin: 3,142 from Devpost; 41 hand-curated official announcements. 228 hackathons, 68 companies, mostly 2024–26.
- Quality: 98 fake "1st place" (First N eligible submissions), 397 "Other winner" are participation/blog prizes, company name variants, 7 dupes, 52 no tags.
- Match today (app.py 206–266, 392–452): IDF word index + weighted bonuses; with Groq: LLM extracts domains/keywords → 45 candidates → LLM picks ≤15 with "why", fit, idea angles.
- Port: phase 1 Postgres FTS; phase 2 pgvector 384-dim (MiniLM/bge-small via transformers.js, or OpenAI small ≈ $0.005 total). Storage < 50 MB.
- No scraper exists in Vault; freshness = new Devpost winners scraper in HackathonHub. 
- Proposed tables: winning_projects, hackathon_analysis, hackathon_winner_matches, user_winner_notes. Endpoints /api/winners, /api/hackathons/[id]/analysis, POST /api/match.
- Risks: Devpost ToS / redistribution of scraped content (show summary + link back); Groq key server-side only; prompt injection from pasted pages.

## B. nofi
- Model: hackathon {id,name,url,projectCwd,rounds[]}, round {id,name,due ISO UTC,done,kind deadline|results}. IST baked into UTC instants; "estimated" only in name text.
- Reminders: deadline 3d/1d/6h/1h/15m; results 1d before + "out now" with 12h grace. Only tightest window fires after downtime (looser marked sent). Dedupe keys roundId:windowKey. Priority 5 for out-now and 1h/15m.
- Move to DB: hackathon_milestones (shared or per-user, kind deadline|results|event, tz, is_estimated), user_milestone_state, notification_prefs, notification_outbox unique(user,milestone,window). Stage changes → outbox.
- Stays in nofi: Claude status, hooks, usage, daily tasks, Kaggle CLI check, toasts.
- Recommends: nofi PULLS /api/me/pipeline every ~15 min with personal access token and runs its own reminders (assumed Vercel only allows 1 cron/day); web does daily digest.
- Edge cases: enter in event tz store UTC; is_estimated flag; results not "overdue"; tightest-window only; "last safe submission" soft deadlines; non-ASCII ntfy headers.

## C. Design fit (Plan agent)
- Base spec fits; rename hackathons → listings with kind (hackathon|meetup|conference|workshop|other); keep /api/hackathons wrapper.
- New tables: milestones, listing_changes, problem_statements (+embedding), past_projects (+suspect_place, origin vault|scraped), ps_matches, user_listings (event stages interested|registered|attended, muted), notification_prefs, push_subscriptions, notifications (outbox + inbox, dedupe_key unique), users.ics_token.
- Jobs: cron/analyze (LLM extract PS/domains/rounds, embed, matches), cron/tick, cron/winners weekly, scripts/seed-vault.
- Claims: Vercel Hobby crons only once/day ±59 min → need external scheduler (QStash / cron-job.org). Neon free ~100 CU-h/month; 15-min tick ≈ 60 CU-h (tight), recommends hourly.
- ICS calendar feed as zero-setup reminders.
- Phases: 0 base spec + listings/milestones/listing_changes; 1 Vault import + browse; 2 reminders MVP; 3 change alerts; 4 analysis + similar winners; 5 tech events; 6 fresh winners scraper.
- Owner decisions: event scope; channels + extra service OK?; AI provider / paid ever?; retire desktop apps?; who edits rounds (private/crowd/admin)? reclassify fake 1st places?

## D. Notifications & scheduling
- Claims (official docs 2026-12-07): Vercel legacy Cron = 1/day on Hobby, BUT new Vercel Schedules (beta) on Hobby allow every 15 min, 15-min jitter, IANA tz, 5,000 runs/billing period. Neon Free now 1 GB/project, 100 CU-h/month, scale-to-zero 5 min. Neon Function Triggers per-minute cron (beta; free-plan availability unclear). QStash free 1,000 msgs/day. cron-job.org free, auto-disables after 25 consecutive failures, failure emails. GitHub Actions 60-day disable.
- Recommend: Vercel Schedule every 15 min → /api/cron/tick; daily scrape 06:00 Asia/Kolkata; cron-job.org backup tick every 30 min (idempotent); heartbeats table + /api/health 503 if tick > 45 min / scrape > 26 h stale, polled by cron-job.org + nofi.
- Channels: Web Push default (iOS needs PWA install 16.4+); Telegram bot optional (recommended for India); Resend email digest only (100/day free); ntfy for owner/power users (public topics readable); WhatsApp skip (~₹3–4k/month at 1k users).
- Model: notification_prefs (tz, offsets_min default {4320,1440,180}, channels, quiet hours, digest_hour, notify_stages), push_subscriptions, channel_links, milestones, hackathon_events (deadline_moved/round_added/results_posted/cancelled), notification_outbox with dedupe_key rem:{user}:{milestone}:{epoch(at)}:{offset}:{channel}. Tick: insert-select due reminders (60-min catch-up) on conflict do nothing → claim with UPDATE … FOR UPDATE SKIP LOCKED RETURNING → send; skip if milestone moved; stuck-row reset.
- Change detection: content_hash, ignore <5 min shifts, missing scraped value = unknown not change.
- Load @1k users: ~27k reminders/month; free tiers hold.

## E. Sources (live probes 2026-12-07)
- HackerEarth scraper BROKEN: /api/v3/challenges/ → 302 /login/. Working JSON: /chrome-extension/events/.
- Unstop robots.txt disallows /api/* (we use it). /api/public/competition/{id} exposes rounds[] (dates, status, result_flag, to_be_announced). Who got shortlisted = login only.
- Devfolio: POST api.devfolio.co/api/search/hackathons works; winner_announce_at; POST /api/search/projects gives projects with prizes won. robots allows all. Low-Med risk.
- Devpost: winners_announced, software/search.json winner bool, /project-gallery badges. ToS bans automated scraping.
- Kaggle official API; MLH microdata; DoraHacks SPA (no API found); lablab JSON-LD.
- Tech events top 3 (India): GDG/Bevy JSON (robots disallows /api/, crawl-delay 2), Luma discover API (undocumented), Meetup city pages JSON-LD. Commudle best India data but no feed. Eventbrite search API removed.
- Auto round results: Unstop partial (round status/result flags, not personal outcome); Devfolio dates + winners; Devpost winners only; HackerEarth/DoraHacks/MLH/lablab impossible → manual. Universal fallback: user-entered rounds/outcomes, forward organizer emails.

## Contradictions noticed so far
1. Vercel Hobby scheduling: C says 1/day only → external scheduler; D says Vercel Schedules beta allows 15-min.
2. Neon free storage: spec 0.5 GB vs D 1 GB.
3. Reminders sent by: B says nofi pulls & sends locally; C/D say server-side tick.
4. Tick frequency: C hourly vs D 15-min (30 fallback) for CU-hours.
5. Table naming/shape differs between A, B, C, D (winning_projects vs past_projects; notifications vs notification_outbox; milestones shapes).

## F. Owner-proxy critic (fact-checked 2026-12-07)
- CONFIRMED: Vercel Hobby Schedules every 15 min, 5,000 runs/period (beta; over-limit runs SKIPPED silently; manual runs count). Legacy cron 1/day. Neon Free 1 GB, 100 CU-h/month, scale-to-zero 5 min — when CU-h run out compute is SUSPENDED until next period. HackerEarth v3 → login (scraper broken); /chrome-extension/events/ works. Unstop /api/public/competition/{id} rounds[] with result_flag. Devpost ToS §4/§7A bans scraping/copying (current devpost.ts already breaks it).
- WRONG: Unstop robots — `Allow: /api/public/*` wins over `Disallow: /api/*`; our endpoint is allowed. Spec "0.5 GB" and "1 cron/day" outdated.
- Resolutions: Vercel Schedules (D right) + external backup; 1 GB; server is source of truth for reminders, nofi = client (pulls inbox, shows toasts, fires tight 1h/15m alerts from cached pipeline); HOURLY tick (15-min ≈ 70+ CU-h → risk of DB suspension = same silent death); dedupe key includes epoch(at).
- Flow breaks: no tech events at launch (weak sources); problem statements unstructured (HTML/PDF/after-registration) → need LLM; Vault has no problem-statement field, 3,142/3,183 Devpost, ~26 India-related → label "similar winners", add Devfolio projects; "applied" and outcomes always manual; applied listings drop out of search after reg closes → per-ID refresh needed; change detection ≤24 h late; channel undecided.
- Top recs: update spec (1 GB, Schedules, hourly tick, daily scrape, heartbeats); dead-man's switch outside Vercel+Neon (cron-job.org hourly /api/health with failure emails; alert CU-h > 70%, Schedules runs > 80%); per-ID refresh for tracked listings → listing_changes → outbox; "similar winners" with confidence, fix 98 fake 1sts, add Devfolio; fix HackerEarth; events behind feature flag.
- Owner decisions: Devpost-derived winners public/login-only/link-only; v1 channel; LLM provider or keyword-only v1; events in v1?; retire Vault desktop + nofi hackathon module?
