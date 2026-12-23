'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/** Runs a change, refreshes the server-rendered page, and keeps the error to show next to the control. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      start(() => router.refresh());
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy: busy || pending, error };
}
