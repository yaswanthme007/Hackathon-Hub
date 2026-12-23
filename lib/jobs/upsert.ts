import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db as defaultDb } from '@/lib/db';
import { randomUUID } from 'node:crypto';
import { listingChanges, listings, milestones } from '@/lib/db/schema';
import { deriveMilestones } from '@/lib/milestones/derive';
import { contentHash, diffListing, normalizeUrl, parsePrizeUsd } from '@/lib/listings/normalize';
import type { ListingInput } from '@/lib/listings/types';
import type { Db } from './heartbeat';

const CHUNK = 100;

function safeNormalize(url: string): string {
  try {
    return normalizeUrl(url);
  } catch {
    return url;
  }
}

type MsInsert = ReturnType<typeof deriveMilestones>[number];

// Insert a milestone by looking up the listing id at execution time, so a vanished or
// concurrently-inserted listing never violates the FK and rolls back the whole batch.
function insertMilestone(database: Db, source: string, externalId: string, m: MsInsert) {
  return database.execute(sql`
    insert into milestones (listing_id, user_id, kind, name, due_at, tz, is_estimated, origin, external_key)
    select l.id, null, ${m.kind}::milestone_kind, ${m.name}, ${m.dueAt.toISOString()}::timestamptz, ${m.tz ?? 'Asia/Kolkata'},
           ${m.isEstimated ?? false}, 'scraped'::milestone_origin, ${m.externalKey}
    from listings l where l.source = ${source}::source and l.external_id = ${externalId}
    on conflict (listing_id, external_key) do nothing`);
}

export async function upsertListings(
  rows: ListingInput[],
  database: Db = defaultDb,
): Promise<{ inserted: number; updated: number; changes: number }> {
  // dedupe by (source, externalId); last occurrence wins
  const byKey = new Map<string, ListingInput>();
  for (const r of rows) byKey.set(`${r.source}\u0000${r.externalId}`, { ...r, url: safeNormalize(r.url) });
  const incoming = [...byKey.values()];
  if (incoming.length === 0) return { inserted: 0, updated: 0, changes: 0 };

  // load existing rows, one query per source
  const idsBySource = new Map<ListingInput['source'], string[]>();
  for (const r of incoming) {
    const a = idsBySource.get(r.source) ?? [];
    a.push(r.externalId);
    idsBySource.set(r.source, a);
  }
  const existing = new Map<string, typeof listings.$inferSelect>();
  for (const [source, ids] of idsBySource) {
    for (let i = 0; i < ids.length; i += 500) {
      const found = await database
        .select()
        .from(listings)
        .where(and(eq(listings.source, source), inArray(listings.externalId, ids.slice(i, i + 500))));
      for (const f of found) existing.set(`${f.source}\u0000${f.externalId}`, f);
    }
  }

  // existing shared scraped milestones for stored listings
  const storedIds = [...existing.values()].map((e) => e.id);
  const msByKey = new Map<string, typeof milestones.$inferSelect>();
  for (let i = 0; i < storedIds.length; i += 500) {
    const found = await database
      .select()
      .from(milestones)
      .where(and(inArray(milestones.listingId, storedIds.slice(i, i + 500)), isNull(milestones.userId)));
    for (const m of found) if (m.externalKey) msByKey.set(`${m.listingId}\u0000${m.externalKey}`, m);
  }

  let inserted = 0;
  let updated = 0;
  let changeCount = 0;
  const now = new Date();
  const groups: unknown[][] = [];

  for (const row of incoming) {
    const stored = existing.get(`${row.source}\u0000${row.externalId}`);
    const hash = contentHash(row);
    const prizeUsd = parsePrizeUsd(row.prizeText);
    const base = {
      kind: row.kind ?? ('hackathon' as const),
      source: row.source,
      externalId: row.externalId,
      url: row.url,
      title: row.title,
      description: row.description,
      imageUrl: row.imageUrl,
      organizer: row.organizer,
      prizeText: row.prizeText,
      prizeUsd,
      tags: row.tags,
      mode: row.mode,
      location: row.location,
      city: row.city,
      country: row.country,
      participants: row.participants,
      registrationDeadline: row.registrationDeadline,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      winnersAnnounced: row.winnersAnnounced ?? false,
      detail: row.detail ?? null,
      prizeInr: row.prizeInr ?? null,
      career: row.career ?? false,
      opensExpectedAt: row.opensExpectedAt ?? null,
      contentHash: hash,
      lastSeenAt: now,
      updatedAt: now,
    };
    if (!stored) {
      inserted++;
      const id = randomUUID();
      const g: unknown[] = [database.insert(listings).values({ ...base, id }).onConflictDoNothing()];
      for (const m of deriveMilestones({ id, kind: row.kind, registrationDeadline: row.registrationDeadline, startsAt: row.startsAt, endsAt: row.endsAt, opensExpectedAt: row.opensExpectedAt })) {
        g.push(insertMilestone(database, row.source, row.externalId, m));
      }
      groups.push(g);
      continue;
    }
    updated++;
    const { patch, changes } = diffListing(stored, row);
    const set = {
      ...patch,
      contentHash: hash,
      ...(row.prizeText != null ? { prizeUsd } : {}),
      lastSeenAt: now,
      updatedAt: now,
    };
    const group: unknown[] = [
      database
        .insert(listings)
        .values(base)
        .onConflictDoUpdate({ target: [listings.source, listings.externalId], set }),
    ];
    // milestones from the merged view (null incoming dates keep stored ones; missing never deletes)
    const merged = {
      id: stored.id,
      kind: stored.kind,
      timezone: stored.timezone,
      startsAt: (patch.startsAt as Date | undefined) ?? stored.startsAt,
      opensExpectedAt: (patch.opensExpectedAt as Date | undefined) ?? stored.opensExpectedAt,
      registrationDeadline: (patch.registrationDeadline as Date | undefined) ?? stored.registrationDeadline,
      endsAt: (patch.endsAt as Date | undefined) ?? stored.endsAt,
    };
    // diffListing already records registration_deadline / ends_at moves; link those to the
    // milestone instead of writing a duplicate row.
    const linkField: Record<string, string> = { reg: 'registration_deadline', sub: 'ends_at' };
    const linked = new Map<string, string>(); // change field -> milestone id
    for (const m of deriveMilestones(merged)) {
      const ex = msByKey.get(`${stored.id}\u0000${m.externalKey}`);
      if (!ex) {
        group.push(insertMilestone(database, row.source, row.externalId, m));
        continue;
      }
      if (Math.abs(m.dueAt.getTime() - ex.dueAt.getTime()) < 5 * 60_000) continue;
      group.push(
        database.execute(sql`
          update milestones set due_at = ${m.dueAt.toISOString()}::timestamptz, updated_at = ${now.toISOString()}::timestamptz
          where external_key = ${m.externalKey} and user_id is null
            and listing_id = (select id from listings where source = ${row.source}::source and external_id = ${row.externalId})`),
      );
      const f = linkField[m.externalKey!];
      if (changes.some((c) => c.field === f)) linked.set(f, ex.id);
      else {
        changeCount++;
        group.push(
          database.insert(listingChanges).values({
            listingId: stored.id,
            field: `milestone:${m.externalKey}`,
            old: ex.dueAt.toISOString(),
            new: m.dueAt.toISOString(),
            milestoneId: ex.id,
            kind: 'deadline_moved',
            detectedAt: now,
          }),
        );
      }
    }
    for (const c of changes) {
      changeCount++;
      group.push(
        database.insert(listingChanges).values({
          listingId: stored.id,
          field: c.field,
          old: c.old,
          new: c.new,
          kind: c.kind,
          milestoneId: linked.get(c.field) ?? null,
          detectedAt: now,
        }),
      );
    }
    groups.push(group);
  }

  // pack whole per-listing groups into chunks of <= CHUNK statements
  const chunks: unknown[][] = [];
  let cur: unknown[] = [];
  for (const g of groups) {
    if (cur.length > 0 && cur.length + g.length > CHUNK) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(...g);
  }
  if (cur.length) chunks.push(cur);
  for (const c of chunks) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await database.batch(c as any);
  }
  return { inserted, updated, changes: changeCount };
}
