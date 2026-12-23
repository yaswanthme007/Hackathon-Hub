import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { signIn } from '@/lib/auth';
import { safeNext } from '@/lib/auth/gate';
import { requireUserId } from '@/lib/auth/require';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next, error } = await searchParams;
  const to = safeNext(next);
  if (await requireUserId()) redirect(to);
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-20">
      <section className="on-board rounded-lg bg-board p-6 text-board-ink sm:p-10">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Private app</h1>
        <p className="mt-2 text-board-muted">Only registered email addresses can open HackathonHub.</p>
        {error && (
          <p role="alert" className="mt-5 font-semibold text-board-stop">
            {error === 'AccessDenied' ? 'That Google account is not registered. Choose another account.' : 'Google sign-in did not finish. Try again.'}
          </p>
        )}
        <form className="mt-7" action={async () => { 'use server'; await signIn('google', { redirectTo: to }, { prompt: 'select_account' }); }}>
          <Button type="submit">Sign in with Google</Button>
        </form>
      </section>
    </div>
  );
}
