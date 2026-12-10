import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { db } from '@/lib/db';
import { milestones, userMilestoneDone } from '@/lib/db/schema';
import { isVisible } from '@/lib/pipeline/queries';
import { isUuid } from '@/lib/pipeline/schemas';
import type { MilestoneCreate, MilestonePatch } from './schemas';

export type MilestoneView = {
  id: string;
  kind: (typeof milestones.$inferSelect)['kind'];
  name: string;
  dueAt: string;
  tz: string;
  isEstimated: boolean;
  origin: (typeof milestones.$inferSelect)['origin'];
  shared: boolean;
  done: boolean;
};
export type MutResult = 'ok' | 'not_found' | 'read_only';

/** Shared + the user's own milestones for a listing; null if the listing is not visible. */
export async function listMilestones(userId: string, listingId: string): Promise<MilestoneView[] | null> {
  if (!(await isVisible(userId, listingId))) return null;
  const rows = await db
    .select({ m: milestones, doneAt: userMilestoneDone.doneAt })
    .from(milestones)
    .leftJoin(
      userMilestoneDone,
      and(eq(userMilestoneDone.milestoneId, milestones.id), eq(userMilestoneDone.userId, userId)),
    )
    .where(and(eq(milestones.listingId, listingId), or(isNull(milestones.userId), eq(milestones.userId, userId))))
    .orderBy(asc(milestones.dueAt), asc(milestones.createdAt));
  return rows.map(({ m, doneAt }) => ({
    id: m.id,
    kind: m.kind,
    name: m.name,
    dueAt: m.dueAt.toISOString(),
    tz: m.tz,
    isEstimated: m.isEstimated,
    origin: m.origin,
    shared: m.userId === null,
    done: doneAt !== null,
  }));
}

export async function createMilestone(
  userId: string,
  listingId: string,
  input: MilestoneCreate,
): Promise<{ id: string } | null> {
  if (!(await isVisible(userId, listingId))) return null;
  const id = randomUUID();
  await db.insert(milestones).values({
    id,
    listingId,
    userId,
    kind: input.kind,
    name: input.name,
    dueAt: new Date(input.dueAt),
    tz: input.tz ?? 'Asia/Kolkata',
    origin: 'user',
  });
  return { id };
}

/** A milestone is addressable if shared, or owned by this user, and its listing is visible. */
async function findAccessible(userId: string, mid: string) {
  if (!isUuid(mid)) return null;
  const [m] = await db
    .select()
    .from(milestones)
    .where(and(eq(milestones.id, mid), or(isNull(milestones.userId), eq(milestones.userId, userId))))
    .limit(1);
  if (!m || !(await isVisible(userId, m.listingId))) return null;
  return m;
}

export async function patchMilestone(userId: string, mid: string, patch: MilestonePatch): Promise<MutResult> {
  const m = await findAccessible(userId, mid);
  if (!m) return 'not_found';
  const shared = m.userId === null;
  if (shared && (patch.name !== undefined || patch.dueAt !== undefined)) return 'read_only';
  if (patch.name !== undefined || patch.dueAt !== undefined) {
    await db
      .update(milestones)
      .set({
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.dueAt !== undefined ? { dueAt: new Date(patch.dueAt) } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(milestones.id, mid), eq(milestones.userId, userId)));
  }
  if (patch.done === true) {
    await db.insert(userMilestoneDone).values({ userId, milestoneId: mid }).onConflictDoNothing();
  } else if (patch.done === false) {
    await db
      .delete(userMilestoneDone)
      .where(and(eq(userMilestoneDone.userId, userId), eq(userMilestoneDone.milestoneId, mid)));
  }
  return 'ok';
}

export async function deleteMilestone(userId: string, mid: string): Promise<MutResult> {
  const m = await findAccessible(userId, mid);
  if (!m) return 'not_found';
  if (m.userId === null) return 'read_only';
  await db.delete(milestones).where(and(eq(milestones.id, mid), eq(milestones.userId, userId)));
  return 'ok';
}
