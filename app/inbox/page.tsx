import type { Metadata } from 'next';
import Link from 'next/link';
import { MarkAllRead } from '@/components/MarkAllRead';
import { SignIn } from '@/components/shell/SignIn';
import { Empty, Page } from '@/components/ui/Page';
import { requireUserId } from '@/lib/auth/require';
import { getInbox, getPrefs } from '@/lib/notify/prefs';
import { formatInTz } from '@/lib/time/format';

export const metadata: Metadata = { title: 'Inbox' };

export default async function InboxPage() {
  const userId = await requireUserId();
  if (!userId) return <SignIn title="Inbox" what="Every reminder, date change and build update in one place." to="/inbox" />;
  const [{ items, unread }, prefs] = await Promise.all([getInbox(userId), getPrefs(userId)]);
  return (
    <Page title="Inbox" lead={items.length ? (unread ? `${unread} unread` : 'All read') : undefined} actions={unread > 0 && <MarkAllRead />}>
      {items.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {items.map((n) => (
            <li key={n.id} className="relative flex gap-3 px-4 py-3 sm:px-5">
              <span className={`mt-2 size-2.5 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-sign'}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className={n.readAt ? 'font-semibold' : 'font-extrabold'}><Link href={n.url.startsWith('/') ? n.url : '/'} className="after:absolute after:inset-0">{n.title}</Link>{!n.readAt && <span className="sr-only"> (unread)</span>}</p>
                <p className="break-words text-muted">{n.body}</p>
              </div>
              {n.sentAt && <time dateTime={n.sentAt.toISOString()} className="shrink-0 text-sm text-muted">{formatInTz(n.sentAt, prefs.tz, { day: 'numeric', month: 'short' })}</time>}
            </li>
          ))}
        </ul>
      ) : <Empty title="Nothing here yet"><p>Reminders, date changes, new finds and build updates will be listed here.</p></Empty>}
    </Page>
  );
}
