import { sql } from 'drizzle-orm';
import {
  boolean, customType, index, integer, jsonb, pgEnum, pgTable, primaryKey, real,
  smallint, text, timestamp, unique, uuid,
} from 'drizzle-orm/pg-core';
import type { AdapterAccountType } from 'next-auth/adapters';
import type { AiReview, ValueReason } from '@/lib/value/types';
import type { Verified } from '@/lib/vault/types';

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
export const sourceEnum = pgEnum('source', [
  'unstop', 'devfolio', 'devpost', 'hackerearth', 'manual', 'mlh', 'hackclub', 'meetup', 'luma', 'watchlist',
]);
export const modeEnum = pgEnum('mode', ['online', 'offline', 'hybrid']);
export const kindEnum = pgEnum('kind', ['hackathon', 'event']);
export const stageEnum = pgEnum('stage', ['saved', 'applied', 'shortlisted', 'accepted', 'rejected']);
export const changeKindEnum = pgEnum('change_kind', [
  'deadline_moved', 'round_added', 'results_posted', 'cancelled',
]);

// NOTE: generated `search` expressions below call immutable_array_to_string(text[], text),
// a SQL function created by hand in drizzle/0000 (array_to_string is only STABLE).
// Any migration regenerating them must keep that helper available.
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
    matchedHash: text('matched_hash'),
    // value scoring (lib/value): rules first, AI review on top
    detail: text('detail'),
    prizeInr: integer('prize_inr'),
    career: boolean('career').notNull().default(false),
    opensExpectedAt: timestamp('opens_expected_at', { withTimezone: true }),
    valueScore: smallint('value_score').notNull().default(0),
    valueTier: text('value_tier').$type<'top' | 'good' | 'hidden'>().notNull().default('hidden'),
    valueReasons: jsonb('value_reasons').$type<ValueReason[]>().notNull().default(sql`'[]'::jsonb`),
    valueFlags: text('value_flags').array().notNull().default(sql`'{}'::text[]`),
    ai: jsonb('ai').$type<AiReview>(),
    analyzedHash: text('analyzed_hash'),
    dupOf: uuid('dup_of'),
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
    index('listings_kind_value_idx').on(t.kind, t.valueTier, t.valueScore),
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
    milestoneId: uuid('milestone_id').references(() => milestones.id, { onDelete: 'set null' }),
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

// ---- enums (v2) ----
export const milestoneKindEnum = pgEnum('milestone_kind', ['registration', 'submission', 'round', 'results', 'other']);
export const milestoneOriginEnum = pgEnum('milestone_origin', ['scraped', 'ai', 'user']);
export const notifTypeEnum = pgEnum('notif_type', ['reminder', 'deadline_changed', 'new_round', 'results', 'digest', 'build']);
export const notifChannelEnum = pgEnum('notif_channel', ['push', 'email', 'inbox']);
export const notifStatusEnum = pgEnum('notif_status', ['pending', 'sending', 'sent', 'failed', 'skipped']);
export const emailModeEnum = pgEnum('email_mode', ['digest', 'important']);
export const pastOriginEnum = pgEnum('past_origin', ['vault', 'devfolio', 'unstop', 'official', 'user']);

// ---- milestones ----
// user_id null = shared/scraped; set = user's private milestone. Plain unique index on
// (listing_id, external_key): NULL external_keys are distinct in Postgres, so many user rows allowed.
export const milestones = pgTable(
  'milestones',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    kind: milestoneKindEnum('kind').notNull(),
    name: text('name').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    tz: text('tz').notNull().default('Asia/Kolkata'),
    isEstimated: boolean('is_estimated').notNull().default(false),
    origin: milestoneOriginEnum('origin').notNull(),
    externalKey: text('external_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('milestones_listing_external_key_uq').on(t.listingId, t.externalKey),
    index('milestones_due_at_idx').on(t.dueAt),
    index('milestones_user_idx').on(t.userId),
  ],
);

export const userMilestoneDone = pgTable(
  'user_milestone_done',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    milestoneId: uuid('milestone_id').notNull().references(() => milestones.id, { onDelete: 'cascade' }),
    doneAt: timestamp('done_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.milestoneId] })],
);

// ---- notification prefs / push / outbox ----
export const notificationPrefs = pgTable('notification_prefs', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  tz: text('tz').notNull().default('Asia/Kolkata'),
  offsetsMin: integer('offsets_min').array().notNull().default(sql`'{4320,1440,180}'::int[]`),
  push: boolean('push').notNull().default(true),
  email: boolean('email').notNull().default(false),
  emailMode: emailModeEnum('email_mode').notNull().default('important'),
  quietStart: smallint('quiet_start'),
  quietEnd: smallint('quiet_end'),
  digestHour: smallint('digest_hour').notNull().default(8),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    failCount: integer('fail_count').notNull().default(0),
    lastOkAt: timestamp('last_ok_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('push_subscriptions_user_idx').on(t.userId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id').references(() => listings.id, { onDelete: 'cascade' }), // null for build updates
    milestoneId: uuid('milestone_id').references(() => milestones.id, { onDelete: 'cascade' }),
    type: notifTypeEnum('type').notNull(),
    channel: notifChannelEnum('channel').notNull(),
    dedupeKey: text('dedupe_key').notNull().unique(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    url: text('url').notNull(),
    sendAfter: timestamp('send_after', { withTimezone: true }).notNull(),
    dueAtSnapshot: timestamp('due_at_snapshot', { withTimezone: true }),
    status: notifStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('notifications_status_send_after_idx').on(t.status, t.sendAfter),
    index('notifications_user_created_idx').on(t.userId, t.createdAt),
  ],
);

export const apiTokens = pgTable('api_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---- builds: projects made with Claude Code, reported by scripts/hub-report.mjs ----
export const buildStateEnum = pgEnum('build_state', ['building', 'blocked', 'finished']);
export const builds = pgTable(
  'builds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    key: text('key').notNull(), // stable per project folder, chosen by the reporter
    name: text('name').notNull(),
    goal: text('goal'),
    listingId: uuid('listing_id').references(() => listings.id, { onDelete: 'set null' }),
    percent: smallint('percent').notNull().default(0),
    state: buildStateEnum('state').notNull().default('building'),
    done: text('done').array().notNull().default(sql`'{}'::text[]`),
    inProgress: text('in_progress').array().notNull().default(sql`'{}'::text[]`),
    next: text('next').array().notNull().default(sql`'{}'::text[]`),
    blockers: text('blockers').array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('builds_user_key_uq').on(t.userId, t.key)],
);

export const buildUpdates = pgTable(
  'build_updates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    buildId: uuid('build_id').notNull().references(() => builds.id, { onDelete: 'cascade' }),
    percent: smallint('percent').notNull(),
    state: buildStateEnum('state').notNull(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('build_updates_build_created_idx').on(t.buildId, t.createdAt)],
);

// ---- past winners ----
export const pastProjects = pgTable(
  'past_projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    uid: text('uid').notNull().unique(),
    origin: pastOriginEnum('origin').notNull(),
    sourceUrl: text('source_url'),
    hackathonName: text('hackathon_name'),
    hackathonUrl: text('hackathon_url'),
    company: text('company'),
    year: integer('year'),
    place: integer('place'),
    prizeLabel: text('prize_label'),
    track: text('track'),
    category: text('category'),
    suspectPlace: boolean('suspect_place').notNull().default(false),
    domain: text('domain'),
    themes: text('themes').array().notNull().default(sql`'{}'::text[]`),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    usesAi: boolean('uses_ai'),
    title: text('title').notNull(),
    tagline: text('tagline'),
    team: text('team').array().notNull().default(sql`'{}'::text[]`),
    teamSize: integer('team_size'),
    github: text('github'),
    demo: text('demo'),
    video: text('video'),
    award: text('award'), // as the source words it
    announcement: text('announcement'), // page that names the winner
    story: text('story'), // the team's write-up as markdown; fetched from their repository when somebody first opens it
    storyAt: timestamp('story_at', { withTimezone: true }),
    verified: text('verified').$type<Verified>(), // where the win is stated; null = never checked
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    // relies on immutable_array_to_string from drizzle/0000
    search: tsvector('search').generatedAlwaysAs(
      sql`setweight(to_tsvector('english', coalesce(title,'')),'A') || setweight(to_tsvector('english', coalesce(tagline,'') || ' ' || coalesce(hackathon_name,'') || ' ' || coalesce(company,'')),'B') || setweight(to_tsvector('english', immutable_array_to_string(tags,' ') || ' ' || immutable_array_to_string(themes,' ') || ' ' || coalesce(domain,'')),'C')`,
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('past_projects_search_gin').using('gin', t.search),
    index('past_projects_tags_gin').using('gin', t.tags),
    index('past_projects_year_idx').on(t.year),
    index('past_projects_hackathon_url_idx').on(t.hackathonUrl),
  ],
);

export const psMatches = pgTable(
  'ps_matches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    problemStatementId: uuid('problem_statement_id'), // FK added when problem_statements exists
    pastProjectId: uuid('past_project_id').notNull().references(() => pastProjects.id, { onDelete: 'cascade' }),
    score: real('score').notNull(),
    rank: integer('rank').notNull(),
    why: text('why'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('ps_matches_listing_project_uq').on(t.listingId, t.pastProjectId),
    index('ps_matches_listing_rank_idx').on(t.listingId, t.rank),
  ],
);

export const matchRequests = pgTable(
  'match_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('match_requests_user_created_idx').on(t.userId, t.createdAt)],
);

export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
export type Milestone = typeof milestones.$inferSelect;
export type NewMilestone = typeof milestones.$inferInsert;
export type Build = typeof builds.$inferSelect;
export type BuildUpdate = typeof buildUpdates.$inferSelect;
