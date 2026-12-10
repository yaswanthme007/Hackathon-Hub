import type { Metadata } from 'next';
import { PlaceholderPage } from '@/components/shell/Placeholder';

export const metadata: Metadata = { title: 'Winners' };

export default function WinnersPage() {
  return <PlaceholderPage title="Winners" description="Browse past winning projects for inspiration." href="/winners" requiresAuth={false} />;
}
