// Shared notification types. Real senders arrive in A5 (lib/notify/senders.ts).

export type EmailMode = 'digest' | 'important';

export type Prefs = {
  tz: string;
  offsetsMin: number[];
  push: boolean;
  email: boolean;
  emailMode: EmailMode;
  quietStart: number | null; // minutes of day in tz
  quietEnd: number | null;
  digestHour: number;
};

export const DEFAULT_PREFS: Prefs = {
  tz: 'Asia/Kolkata',
  offsetsMin: [4320, 1440, 180],
  push: true,
  email: false,
  emailMode: 'important',
  quietStart: null,
  quietEnd: null,
  digestHour: 8,
};

export type Channel = 'push' | 'email' | 'inbox';
export type NotifType = 'reminder' | 'deadline_changed' | 'new_round' | 'results' | 'digest' | 'build';

/** What a sender gets: display fields + the dedupe key (Resend idempotency key). */
export type OutgoingNotif = {
  id: string;
  type: NotifType;
  title: string;
  body: string;
  url: string;
  dedupeKey: string;
};

export type PushSub = { id: string; endpoint: string; p256dh: string; auth: string };

export type PushResult = 'ok' | 'gone' | 'error' | 'skipped';
export type EmailResult = 'ok' | 'error' | 'skipped';

/** Injected delivery functions. 'skipped' = channel not configured (no keys). */
export type Senders = {
  push(sub: PushSub, n: OutgoingNotif): Promise<PushResult>;
  email(to: string, n: OutgoingNotif): Promise<EmailResult>;
};

export const nullSenders: Senders = {
  push: async () => 'skipped',
  email: async () => 'skipped',
};
