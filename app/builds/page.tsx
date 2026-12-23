import type { Metadata } from 'next';
import Link from 'next/link';
import { BuildCard } from '@/components/BuildCard';
import { SignIn } from '@/components/shell/SignIn';
import { Empty, Page } from '@/components/ui/Page';
import { requireUserId } from '@/lib/auth/require';
import { listBuilds } from '@/lib/builds/queries';
import { getPrefs } from '@/lib/notify/prefs';
import { getPipeline } from '@/lib/pipeline/queries';

export const metadata: Metadata = { title: 'Builds' };

export default async function BuildsPage() {
  const userId = await requireUserId();
  if (!userId) return <SignIn title="Builds" what="How far each project built with Claude Code has got." to="/builds" />;
  const [builds, pipeline, prefs] = await Promise.all([listBuilds(userId), getPipeline(userId), getPrefs(userId)]);
  const choices = pipeline.items.map((i) => ({ id: i.listing.id, title: i.listing.title }));
  return (
    <Page title="Builds" lead="Projects you build with Claude Code. You get a notification when one finishes, needs you, or passes another quarter.">
      {builds.length ? <div className="space-y-5">{builds.map((b) => <BuildCard key={b.id} build={b} choices={choices} tz={prefs.tz} />)}</div> : (
        <Empty title="No project has reported yet">
          <p>Connect Claude Code once in <Link href="/settings#claude-code" className="font-semibold text-link hover:underline">Settings</Link>. After that, every project with a STATUS.md file shows up here by itself.</p>
        </Empty>
      )}
    </Page>
  );
}
