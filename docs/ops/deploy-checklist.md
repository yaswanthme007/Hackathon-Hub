# Deploy checklist (owner steps)

Use placeholders below; never commit real values.

## 1. Google OAuth client
`AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`: the code falls back to the old `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` already in Vercel, so the existing OAuth client works if its redirect URI matches. Only if it doesn't exist anymore: In Google Cloud Console create an OAuth 2.0 Web client and add the authorized redirect URI:

`https://<vercel-domain>/api/auth/callback/google`

(Also `http://localhost:3000/api/auth/callback/google` for local dev.)

## 2. Vercel environment variables
- `DATABASE_URL` (Neon pooled, production branch)
- `AUTH_SECRET` (generate with `npx auth secret`)
- `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- `CRON_SECRET` (long random string; Vercel sends it as the Bearer token to the cron route)
- `ALLOWED_EMAILS` (comma-separated, e.g. `you@example.com`)
- Optional: `SCRAPE_SOURCES` (leave unset to use the defaults)

Delete leftover variables from the old Supabase setup, if present: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SCRAPE_SECRET`.

## 3. Migrate production DB (once)
Run `npm run db:migrate` locally with `.env.local` pointing at the production Neon branch (`DATABASE_URL_UNPOOLED`).

## 4. Deploy
Deploy from `master`. `vercel.json` registers the daily cron (00:30 UTC / 06:00 IST).

## 5. First scrape
Trigger manually from `/admin/scrape` on the deployed site (it POSTs `/api/cron/scrape`; type your `CRON_SECRET` as the Bearer token), or:
`curl -X POST https://<vercel-domain>/api/cron/scrape -H "Authorization: Bearer $CRON_SECRET"`

The first scrape uses the default 3 sources (devpost, hackerearth, devfolio); unstop is excluded.

## 6. Monitoring
Create a cron-job.org job: `GET https://<vercel-domain>/api/health` hourly, notify `you@example.com` on failure (non-200). 503 reasons: `never_ran`, `last_run_failed`, `stale` (>26h), `db_unreachable`.

## Known
Unstop returns 403 to our User-Agent and is excluded by default; decide whether to keep it off.
