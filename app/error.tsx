'use client';
import { Button } from '@/components/ui/Button';
import { Page } from '@/components/ui/Page';

export default function ErrorPage({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <Page title="This page could not load" lead="The database may be waking up. Trying again usually works."><Button onClick={() => unstable_retry()}>Try again</Button></Page>;
}
