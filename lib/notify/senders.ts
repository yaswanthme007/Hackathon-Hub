import { sendNotification } from 'web-push';
import { Resend } from 'resend';
import type { EmailResult, OutgoingNotif, PushResult, PushSub, Senders } from './types';

type Env = Record<string, string | undefined>;

export const appUrl = (env: Env = process.env) =>
  (env.APP_URL ?? (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')).replace(/\/+$/, '');

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Missing keys mean the channel is off: rows are marked skipped, nothing throws. */
export function realSenders(env: Env = process.env): Senders {
  const pushReady = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
  const resend = env.RESEND_API_KEY && env.EMAIL_FROM ? new Resend(env.RESEND_API_KEY) : null;

  return {
    async push(sub: PushSub, n: OutgoingNotif): Promise<PushResult> {
      if (!pushReady) return 'skipped';
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.dedupeKey }),
          {
            vapidDetails: { subject: env.VAPID_SUBJECT!, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! },
            TTL: 12 * 3600, urgency: 'high', timeout: 10_000,
          },
        );
        return 'ok';
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        return code === 404 || code === 410 ? 'gone' : 'error';
      }
    },
    async email(to: string, n: OutgoingNotif): Promise<EmailResult> {
      if (!resend) return 'skipped';
      const link = `${appUrl(env)}${n.url}`;
      const { error } = await resend.emails.send(
        {
          from: env.EMAIL_FROM!, to, subject: n.title.replace(/[\r\n]+/g, ' ').slice(0, 200), text: `${n.body}\n\n${link}`,
          html: `<p>${esc(n.body)}</p><p><a href="${esc(link)}">Open in HackathonHub</a></p>`,
        },
        { idempotencyKey: n.dedupeKey.slice(0, 256) },
      );
      return error ? 'error' : 'ok';
    },
  };
}
