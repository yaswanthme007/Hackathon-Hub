import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { notificationPrefs, notifications, pushSubscriptions } from '@/lib/db/schema';
import { toPrefs } from './tick';

const validTz = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};
const minuteOfDay = z.number().int().min(0).max(1439).nullable();

export const prefsSchema = z
  .object({
    tz: z.string().max(60).refine(validTz, 'Unknown time zone'),
    offsetsMin: z.array(z.number().int().min(1).max(20160)).min(1).max(5).transform((a) => [...new Set(a)].sort((x, y) => y - x)),
    push: z.boolean(),
    email: z.boolean(),
    quietStart: minuteOfDay,
    quietEnd: minuteOfDay,
  })
  .partial()
  .strict()
  .refine((v) => (v.quietStart === undefined) === (v.quietEnd === undefined) && (v.quietStart == null) === (v.quietEnd == null), 'Set both quiet hours, or neither');

export const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export const readSchema = z.union([z.object({ ids: z.array(z.uuid()).min(1).max(200) }).strict(), z.object({ all: z.literal(true) }).strict()]);

export async function getPrefs(userId: string) {
  const [row] = await db.select().from(notificationPrefs).where(eq(notificationPrefs.userId, userId));
  return toPrefs(row);
}

export async function savePrefs(userId: string, patch: z.output<typeof prefsSchema>) {
  const set = { ...patch, updatedAt: new Date() };
  await db.insert(notificationPrefs).values({ userId, ...set }).onConflictDoUpdate({ target: notificationPrefs.userId, set });
  return getPrefs(userId);
}

export async function saveSubscription(userId: string, s: z.infer<typeof subscriptionSchema>) {
  const set = { userId, p256dh: s.keys.p256dh, auth: s.keys.auth, failCount: 0 };
  await db.insert(pushSubscriptions).values({ endpoint: s.endpoint, ...set }).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set });
}

export async function removeSubscription(userId: string, endpoint: string) {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, userId)));
}

const mine = (userId: string) => and(eq(notifications.userId, userId), eq(notifications.channel, 'inbox'), eq(notifications.status, 'sent'));

export async function countUnread(userId: string): Promise<number> {
  const [{ n }] = await db.select({ n: count() }).from(notifications).where(and(mine(userId), isNull(notifications.readAt)));
  return Number(n);
}

export async function getInbox(userId: string, limit = 60) {
  const [items, unread] = await Promise.all([
    db.select({ id: notifications.id, type: notifications.type, title: notifications.title, body: notifications.body, url: notifications.url, sentAt: notifications.sentAt, readAt: notifications.readAt })
      .from(notifications).where(mine(userId)).orderBy(desc(notifications.sentAt)).limit(limit),
    countUnread(userId),
  ]);
  return { items, unread };
}

export async function markRead(userId: string, which: z.infer<typeof readSchema>) {
  await db.update(notifications).set({ readAt: new Date() })
    .where(and(mine(userId), isNull(notifications.readAt), 'ids' in which ? inArray(notifications.id, which.ids) : undefined));
}
