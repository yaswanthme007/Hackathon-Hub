import { sql } from 'drizzle-orm';
import {
  boolean, customType, index, integer, jsonb, pgEnum, pgTable, primaryKey,
  text, timestamp, unique, uuid,
} from 'drizzle-orm/pg-core';
import type { AdapterAccountType } from 'next-auth/adapters';

// ---- Auth.js tables (verbatim from @auth/drizzle-adapter's Postgres schema) ----
export const users = pgTable('user', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  email: text('email').unique(),
  emailVerified: timestamp('emailVerified', { mode: 'date' }),
  image: text('image'),
});

export const accounts = pgTable(
  'account',
  {
    userId: text('userId').notNull().references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AdapterAccountType>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('providerAccountId').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
);

export const sessions = pgTable('session', {
  sessionToken: text('sessionToken').primaryKey(),
  userId: text('userId').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { mode: 'date' }).notNull(),
});

export const verificationTokens = pgTable(
  'verificationToken',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { mode: 'date' }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })],
);

// ---- Enums ----
export const sourceEnum = pgEnum('source', ['unstop', 'devfolio', 'devpost', 'hackerearth', 'manual']);
export const modeEnum = pgEnum('mode', ['online', 'offline', 'hybrid']);
export const kindEnum = pgEnum('kind', ['hackathon', 'event']);
export const stageEnum = pgEnum('stage', ['saved', 'applied', 'shortlisted', 'accepted', 'rejected']);
export const changeKindEnum = pgEnum('change_kind', [
  'deadline_moved', 'round_added', 'results_posted', 'cancelled',
]);

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

// ---- listings ----
export const listings = pgTable(
  'listings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: kindEnum('kind').notNull().default('hackathon'),
    source: sourceEnum('source').notNull(),
    externalId: text('external_id').notNull(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    organizer: text('organizer'),
    prizeText: text('prize_text'),
    prizeUsd: integer('prize_usd'),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    domains: text('domains').array().notNull().default(sql`'{}'::text[]`),
    mode: modeEnum('mode'),
    location: text('location'),
    city: text('city'),
    country: text('country'),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    participants: integer('participants'),
    registrationDeadline: timestamp('registration_deadline', { withTimezone: true }),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    winnersAnnounced: boolean('winners_announced').notNull().default(false),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    contentHash: text('content_hash'),
    analysisStatus: text('analysis_status').notNull().default('pending'),
    analyzedAt: timestamp('analyzed_at', { withTimezone: true }),
    search: tsvector('search').generatedAlwaysAs(
      sql`setweight(to_tsvector('english', coalesce(title,'')),'A') || setweight(to_tsvector('english', coalesce(organizer,'') || ' ' || immutable_array_to_string(tags,' ') || ' ' || immutable_array_to_string(domains,' ')),'B') || setweight(to_tsvector('english', coalesce(description,'')),'C')`,
    ),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('listings_source_external_id_uq').on(t.source, t.externalId),
    index('listings_search_gin').using('gin', t.search),
    index('listings_tags_gin').using('gin', t.tags),
    index('listings_registration_deadline_idx').on(t.registrationDeadline),
    index('listings_ends_at_idx').on(t.endsAt),
    index('listings_created_by_idx').on(t.createdBy),
  ],
);

// ---- user_listings ----
export const userListings = pgTable(
  'user_listings',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    stage: stageEnum('stage').notNull().default('saved'),
    notes: text('notes'),
    chatLinks: jsonb('chat_links').notNull().default(sql`'[]'::jsonb`),
    muted: boolean('muted').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listingId] })],
);

// ---- listing_changes ----
export const listingChanges = pgTable(
  'listing_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    old: text('old'),
    new: text('new'),
    kind: changeKindEnum('kind').notNull(),
    detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('listing_changes_listing_detected_idx').on(t.listingId, t.detectedAt)],
);

// ---- scrape_runs / heartbeats ----
export const scrapeRuns = pgTable('scrape_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  job: text('job').notNull(),
  source: text('source'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  ok: boolean('ok'),
  count: integer('count'),
  error: text('error'),
});

export const heartbeats = pgTable('heartbeats', {
  name: text('name').primaryKey(),
  lastOkAt: timestamp('last_ok_at', { withTimezone: true }),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  lastError: text('last_error'),
  durationMs: integer('duration_ms'),
});

export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
