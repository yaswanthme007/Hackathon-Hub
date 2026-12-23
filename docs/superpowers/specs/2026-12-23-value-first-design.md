# Value-first HackathonHub: design and plan

Date: 2026-12-23. Status: approach approved by owner ("rules + AI check + watchlist, complete this project").
Builds on `2026-12-07-backend-neon-drizzle-design.md` and the v2 release plan (A5, A6, C2-C7, D1).

## Intent
Open one page, see only hackathons and tech events worth applying to, apply, and never miss a date.
Projects built for them with Claude Code report progress to the owner's phone.

## Owner decisions
- Not every hackathon. Only high cash, jobs/placement, big tech, or opportunities abroad.
- Cities: Chennai, Bangalore, Hyderabad, plus online.
- Approach: fixed rules shortlist, AI verifies, plus a big-tech watchlist.
- Phone: web app with notifications and project completion status. Better visuals.

## Approaches considered
1. Rules only: free, but fake prize figures pass. 2. **Rules + AI + watchlist (picked).** 3. Hand-picked only: misses new ones.

## Value rules (Claude's call, owner can correct)
- Cash: INR 1,00,000+ (Unstop); USD 5,000+ (global sources).
- Career: job, internship or interview listed as a prize. Big tech: run by a major company. Abroad: funded travel.
- Place: online, or the three cities. Elsewhere only with INR 5,00,000+, a career prize or funded travel.
- Events: the three cities, big tech or hiring only.
- Prize above INR 25,00,000 on an open platform from an unknown organiser is "unverified": it earns few points until AI confirms.
- Everything else is hidden, not deleted ("Show everything").

## Anti-goals
Bypassing logins or blocks; claiming a fact the page does not state; showing an AI guess as confirmed.

## Architecture
- Scrapers return `ListingInput` with `prizeInr`, `career`, `detail`, `kind`, `opensExpectedAt`.
- `lib/value/score.ts`: pure `scoreListing(l, ai) -> {score, tier, reasons, flags}`. `lib/value/refresh.ts` writes scores and cross-source duplicates after each scrape.
- `lib/value/review.ts`: Groq `openai/gpt-oss-120b`, strict JSON schema, only for shortlisted listings, cached by content hash. No key: skipped, listing says "not checked".
- `builds` + `build_updates`: `POST /api/me/builds/report` (token) from `scripts/hub-report.mjs`, which reads a project's STATUS.md. Push on finished, blocked and every 25%.
- Senders: web-push + Resend. Installable web app; `/today` is the phone glance page.

## Visual direction: departures board
Opportunities are departures; the closing time is what matters. Airport wayfinding: sign yellow, deep navy board, cool grey
floor. One typeface (Overpass, drawn from road signs). The board is the one bold element; everything else stays quiet. Light and dark.

## Review focus
1. INR 10 crore prize from an unknown organiser: visible only as unverified, never top. 2. "Flight" in a drone contest is not travel abroad.
3. Unstop answers 200 with 0 rows or 403: source marked failed, existing listings kept. 4. AI returns junk or is rate limited: rule score stands, retried next day.
5. The same hackathon on two sites: listed once; if one copy is tracked it is the one shown.

## Plan (test first, one commit each)
1. Schema 0003. 2. Unstop fix + new sources + watchlist. 3. Scoring + refresh + query. 4. AI review job. 5. Senders, prefs, inbox, PWA.
6. Change alerts. 7. Builds + reporter. 8. Design system + pages. 9. Remove old UI, lint, build, visual check. 10. Docs, Neon run.
Deploy, production migration and push to GitHub wait for the owner's go-ahead.
