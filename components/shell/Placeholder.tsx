import { Construction } from 'lucide-react';
import { auth } from '@/lib/auth';
import { EmptyState } from '@/components/ui/EmptyState';
import { Page, PageHeader } from './PageHeader';
import { SignInPrompt } from './SignInPrompt';

/**
 * Temporary page body for v2 routes not built yet. Owner-only routes show a
 * sign-in prompt when signed out. Replaced by the real screens in C2–C6.
 */
export async function PlaceholderPage({
  title,
  description,
  href,
  requiresAuth,
}: {
  title: string;
  description: string;
  href: string;
  requiresAuth: boolean;
}) {
  const session = requiresAuth ? await auth() : null;
  return (
    <Page>
      <PageHeader title={title} description={description} />
      {requiresAuth && !session?.user ? (
        <SignInPrompt
          title={`Sign in to open ${title}`}
          description="HackathonHub is a personal tracker. Sign in with the owner's Google account to continue."
          callbackUrl={href}
        />
      ) : (
        <EmptyState
          icon={<Construction />}
          title="Coming in this release"
          description={`${title} is being rebuilt for HackathonHub v2.`}
        />
      )}
    </Page>
  );
}
