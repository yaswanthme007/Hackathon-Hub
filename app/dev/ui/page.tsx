import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Showcase } from './Showcase';

export const metadata: Metadata = { title: 'UI kit', robots: { index: false } };

function requestTime(): number {
  return Date.now();
}

/** Dev-only component gallery for design review. 404s in production builds. */
export default function DevUiPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  // Read once per request on the server so SSR and hydration see identical sample dates.
  return <Showcase nowMs={requestTime()} />;
}
