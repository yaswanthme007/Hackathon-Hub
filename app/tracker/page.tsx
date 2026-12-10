import type { Metadata } from 'next';
import { PlaceholderPage } from '@/components/shell/Placeholder';

export const metadata: Metadata = { title: 'Tracker' };

export default function TrackerPage() {
  return <PlaceholderPage title="Tracker" description="Hackathons you're registered for or watching, by stage." href="/tracker" requiresAuth={true} />;
}
