# HackathonHub

A private app for one person: shows only the hackathons and tech events worth applying to, reminds you before every date, and shows how far each project built with Claude Code has got. Every page and API needs a Google sign-in with an email in `ALLOWED_EMAILS` (`proxy.ts`); the list is read on every request, so an email taken off it loses access as soon as the change is deployed.

## What counts as worth it

Rules live in `lib/value/score.ts`:

- cash of at least 1 lakh rupees (about 5,000 US dollars on worldwide sites)
- a job, internship or interview as a prize
- run by a big tech company
- a paid trip abroad

Place: online, Chennai, Bengaluru or Hyderabad. Further away only for 5 lakh or more, a career prize or paid travel. Everything else is hidden, not deleted ("Show everything found").

With `GROQ_API_KEY` set, an AI reads each shortlisted page once a day. A claim counts only when the sentence it quotes is really on the page. Very large prizes from unknown organisers stay "not verified" until then.

## Sites checked

Unstop, Devfolio, Devpost, HackerEarth, MLH, Hack Club, Meetup and Luma (tech events), plus a hand-kept watchlist of big programmes in `lib/watchlist/data.ts`. Only public pages and feeds are read, with an honest user agent and no logins. A site that fails keeps its last known entries and shows as failed in Settings.

## Pages

| Page | What it does |
|---|---|
| `/today` | Phone home: next dates, builds, what to apply to |
| `/` | The board |
| `/h/[id]` | One hackathon: dates, notes, links, and past projects to search and read (this organiser's first) |
| `/tracker` | My list, by stage; add one yourself |
| `/builds` | Progress of Claude Code projects |
| `/winners` | 3,711 past winners to search, and matching against your problem statement |
| `/winners/[uid]` | One project: video, the team's write-up, links, and how the win was checked |
| `/inbox`, `/settings` | Notifications, reminder times, keys, site status |

## Run it

```
npm ci
docker run -d --name hackhub-dev-pg -p 127.0.0.1:55433:5432 -e POSTGRES_PASSWORD=dev postgres:16-alpine
npm run dev:local
```

`dev:local` uses a database on this computer and never touches Neon. `npm run dev` uses whatever `.env.local` points to, which may be production.

| Command | Purpose |
|---|---|
| `npm test` | Full suite on the local Postgres |
| `npm run test:neon` | Same suite on the Neon test branch |
| `npm run lint`, `npm run build` | Checks |
| `npm run db:migrate` | Applies migrations to `DATABASE_URL_UNPOOLED` |
| `npm run db:seed-vault -- --prod` | Loads past winners (the vault, plus `data/winners-added.json`), then redoes the matches |

## Daily and hourly jobs

| Job | When | Started by |
|---|---|---|
| `/api/cron/scrape` | 06:00 IST | Vercel |
| `/api/cron/review` | 08:00 IST: AI check, then "new and worth it" notification | Vercel |
| `/api/cron/tick` | hourly: reminders and date changes | GitHub Actions (`.github/workflows/tick.yml`) |

All need `Authorization: Bearer $CRON_SECRET`. `/api/health` answers 503 when one is late or failed.

## Claude Code progress

`scripts/hub-report.mjs` reads a project's `STATUS.md` (sections Goal, Done, In progress, Next, Blockers) and sends it to `/api/me/builds/report`. Percent is finished items out of all items, or a `Progress: 60%` line if there is one. A `Hackathon: https://...` line links it to a hackathon on your list.

1. Settings, Claude Code, Create key. Save the text it shows as `.hackhub.json` in your user folder.
2. `node scripts/hub-report.mjs <project folder>` sends one now; `--dry` only prints.
3. To send after every Claude Code reply, add a Stop hook that runs it with `--hook`.

Deploying: `docs/ops/deploy-checklist.md`. Design: `docs/superpowers/specs/2026-12-23-value-first-design.md`.
