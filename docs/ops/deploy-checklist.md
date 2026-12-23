# Deploy checklist

Use placeholders below; never commit real values.

1. **Google sign-in.** Authorized redirect URI: `https://<vercel-domain>/api/auth/callback/google` (and `http://localhost:3000/...` for local use).
2. **Vercel variables.** Required: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `CRON_SECRET`, `ALLOWED_EMAILS`.
   `ALLOWED_EMAILS` is the list of people who may open the app, separated by commas. Empty means nobody. Redeploy after changing it.
   Notifications: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. AI check: `GROQ_API_KEY`. Email: `RESEND_API_KEY`, `EMAIL_FROM`.
   Remove `SCRAPE_SOURCES` if it is set, or the new sites are skipped. Remove old Supabase, `SCRAPE_SECRET` and `NEXTAUTH_*` variables.
3. **Database.** Take a Neon branch or snapshot of production first. Then `npm run db:migrate` with `DATABASE_URL_UNPOOLED` pointing at production. Migrations 0001 to 0004 only add things, so the old version keeps working until the deploy.
4. **Past winners.** `npm run db:seed-vault -- --prod`, from a PC that also has the `hackvault` folder next to this one. It redoes the matches at the end.
5. **Deploy** from `master`.
6. **GitHub secrets** `APP_URL` and `CRON_SECRET`, then run the "Hourly reminders" workflow once by hand. It also fails, and emails you, when `/api/health` is unhealthy.
7. **First check of all sites:** Settings, Sites checked, "Check all sites now". Look at the Unstop row: it answers from a home connection but may refuse Vercel's servers.
8. **Check the lock** in a private window: `/` must go to the sign-in page and `/api/listings` must answer 401.
9. **Phone:** open the site, sign in, install it (Android: Install app; iPhone: Share, Add to Home Screen), then turn on notifications and send a test.
