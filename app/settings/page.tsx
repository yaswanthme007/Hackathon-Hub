import type { Metadata } from 'next';
import { PlaceholderPage } from '@/components/shell/Placeholder';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return <PlaceholderPage title="Settings" description="Time zone, reminder timing, and notification channels." href="/settings" requiresAuth={true} />;
}
