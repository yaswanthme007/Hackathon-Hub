import type { Metadata } from 'next';
import { PlaceholderPage } from '@/components/shell/Placeholder';

export const metadata: Metadata = { title: 'Inbox' };

export default function InboxPage() {
  return <PlaceholderPage title="Inbox" description="Reminders and changes to hackathons you track." href="/inbox" requiresAuth={true} />;
}
