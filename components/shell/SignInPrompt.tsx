'use client';

import { Lock } from 'lucide-react';
import { signIn } from 'next-auth/react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

/** Shown instead of owner-only pages (Tracker, Inbox, Settings) when signed out. */
export function SignInPrompt({ title, description, callbackUrl }: { title: string; description: string; callbackUrl: string }) {
  return (
    <Card className="mx-auto flex max-w-md flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-text ring-1 ring-inset ring-violet-500/25" aria-hidden="true">
        <Lock className="size-5" />
      </span>
      <h2 className="text-[15px] font-semibold text-fg">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-fg-muted">{description}</p>
      <Button className="mt-6" size="lg" leftIcon={<GoogleMark />} onClick={() => signIn('google', { callbackUrl })}>
        Continue with Google
      </Button>
    </Card>
  );
}
