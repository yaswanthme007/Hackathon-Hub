import { signIn } from '@/lib/auth';
import { buttonClass } from '@/components/ui/Button';
import { Page } from '@/components/ui/Page';

/** Shown in place of a private page. Only the owner's email can get in. */
export function SignIn({ title, what, to }: { title: string; what: string; to: string }) {
  return (
    <Page title={title} lead={what}>
      <form action={async () => { 'use server'; await signIn('google', { redirectTo: to }); }}>
        <button className={buttonClass('primary')}>Sign in with Google</button>
      </form>
    </Page>
  );
}
