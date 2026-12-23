import type { Metadata } from 'next';
import { RefreshButton, ReminderSettings, TokenSettings } from '@/components/SettingsForms';
import { SignIn } from '@/components/shell/SignIn';
import { Button } from '@/components/ui/Button';
import { Page } from '@/components/ui/Page';
import { signOut } from '@/lib/auth';
import { requireUserId } from '@/lib/auth/require';
import { listTokens } from '@/lib/auth/tokens';
import { getSourceStatus } from '@/lib/jobs/status';
import { SOURCE_LABEL } from '@/lib/listings/show';
import { getPrefs } from '@/lib/notify/prefs';
import { appUrl } from '@/lib/notify/senders';
import { formatInTz } from '@/lib/time/format';

export const metadata: Metadata = { title: 'Settings' };
const HOUR = 3_600_000;

function Section({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-4 border-t border-line py-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-10">
      <div><h2 className="text-xl font-bold">{title}</h2><p className="mt-1 text-muted">{lead}</p></div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function SettingsPage() {
  const now = new Date();
  const userId = await requireUserId();
  if (!userId) return <SignIn title="Settings" what="Notifications, Claude Code and the sites that are checked." to="/settings" />;
  const [prefs, tokens, { sources, jobs }] = await Promise.all([getPrefs(userId), listTokens(userId), getSourceStatus()]);
  const env = process.env;
  const services = [
    { name: 'Phone and browser notifications', on: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT), off: 'Needs the VAPID keys' },
    { name: 'Email', on: !!(env.RESEND_API_KEY && env.EMAIL_FROM), off: 'Needs a Resend key' },
    { name: 'AI check of prizes and rules', on: !!env.GROQ_API_KEY, off: 'Needs a Groq key' },
    { name: 'Hourly reminders', on: !!jobs.tick?.lastOkAt && now.getTime() - jobs.tick.lastOkAt.getTime() < 2 * HOUR, off: jobs.tick ? 'Has not run in the last 2 hours' : 'Has never run' },
  ];
  return (
    <Page title="Settings">
      <Section id="notifications" title="Notifications" lead="Reminders before each date, date changes, new finds and build updates.">
        <ReminderSettings prefs={prefs} emailReady={services[1].on} />
      </Section>
      <Section id="claude-code" title="Claude Code" lead="Lets projects on your computer report their progress here.">
        <TokenSettings tokens={tokens.map((t) => ({ id: t.id, name: t.name, lastUsed: t.lastUsedAt ? formatInTz(t.lastUsedAt, prefs.tz) : null }))} url={appUrl()} />
      </Section>
      <Section id="sites" title="Sites checked" lead="Every morning around 6. A site that fails keeps its last known hackathons.">
        <ul className="mb-4 divide-y divide-line border-y border-line">
          {sources.map((s) => (
            <li key={s.source} className="flex flex-wrap justify-between gap-x-4 py-2.5">
              <span className="font-semibold">{s.source === 'watchlist' ? 'Your watchlist' : SOURCE_LABEL[s.source] ?? s.source}</span>
              <span className={s.ok ? 'text-muted' : 'font-semibold text-stop'}>{s.ok ? `${s.count} found` : 'Failed'}, {formatInTz(s.at, prefs.tz, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              {!s.ok && s.error && <span className="w-full break-words text-sm text-muted">{s.error.slice(0, 200)}</span>}
            </li>
          ))}
          {!sources.length && <li className="py-2.5 text-muted">No site has been checked yet.</li>}
        </ul>
        <RefreshButton />
      </Section>
      <Section id="services" title="Services" lead="Keys live in the server settings, never on this page.">
        <ul className="divide-y divide-line border-y border-line">
          {services.map((s) => <li key={s.name} className="flex flex-wrap justify-between gap-x-4 py-2.5"><span className="font-semibold">{s.name}</span><span className={s.on ? 'text-go' : 'text-muted'}>{s.on ? 'On' : s.off}</span></li>)}
        </ul>
      </Section>
      <form className="border-t border-line pt-8" action={async () => { 'use server'; await signOut({ redirectTo: '/signin' }); }}><Button type="submit" look="secondary">Sign out</Button></form>
    </Page>
  );
}
