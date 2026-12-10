CREATE TYPE "public"."email_mode" AS ENUM('digest', 'important');--> statement-breakpoint
CREATE TYPE "public"."milestone_kind" AS ENUM('registration', 'submission', 'round', 'results', 'other');--> statement-breakpoint
CREATE TYPE "public"."milestone_origin" AS ENUM('scraped', 'ai', 'user');--> statement-breakpoint
CREATE TYPE "public"."notif_channel" AS ENUM('push', 'email', 'inbox');--> statement-breakpoint
CREATE TYPE "public"."notif_status" AS ENUM('pending', 'sending', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."notif_type" AS ENUM('reminder', 'deadline_changed', 'new_round', 'results', 'digest');--> statement-breakpoint
CREATE TYPE "public"."past_origin" AS ENUM('vault', 'devfolio', 'unstop', 'official', 'user');--> statement-breakpoint
CREATE TABLE "api_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "match_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"user_id" text,
	"kind" "milestone_kind" NOT NULL,
	"name" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"tz" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"is_estimated" boolean DEFAULT false NOT NULL,
	"origin" "milestone_origin" NOT NULL,
	"external_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "milestones_listing_external_key_uq" UNIQUE("listing_id","external_key")
);
--> statement-breakpoint
CREATE TABLE "notification_prefs" (
	"user_id" text PRIMARY KEY NOT NULL,
	"tz" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"offsets_min" integer[] DEFAULT '{4320,1440,180}'::int[] NOT NULL,
	"push" boolean DEFAULT true NOT NULL,
	"email" boolean DEFAULT false NOT NULL,
	"email_mode" "email_mode" DEFAULT 'important' NOT NULL,
	"quiet_start" smallint,
	"quiet_end" smallint,
	"digest_hour" smallint DEFAULT 8 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"listing_id" uuid NOT NULL,
	"milestone_id" uuid,
	"type" "notif_type" NOT NULL,
	"channel" "notif_channel" NOT NULL,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"url" text NOT NULL,
	"send_after" timestamp with time zone NOT NULL,
	"due_at_snapshot" timestamp with time zone,
	"status" "notif_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "past_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uid" text NOT NULL,
	"origin" "past_origin" NOT NULL,
	"source_url" text,
	"hackathon_name" text,
	"hackathon_url" text,
	"company" text,
	"year" integer,
	"place" integer,
	"prize_label" text,
	"track" text,
	"category" text,
	"suspect_place" boolean DEFAULT false NOT NULL,
	"domain" text,
	"themes" text[] DEFAULT '{}'::text[] NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"uses_ai" boolean,
	"title" text NOT NULL,
	"tagline" text,
	"team" text[] DEFAULT '{}'::text[] NOT NULL,
	"team_size" integer,
	"github" text,
	"demo" text,
	"video" text,
	"search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(title,'')),'A') || setweight(to_tsvector('english', coalesce(tagline,'') || ' ' || coalesce(hackathon_name,'') || ' ' || coalesce(company,'')),'B') || setweight(to_tsvector('english', immutable_array_to_string(tags,' ') || ' ' || immutable_array_to_string(themes,' ') || ' ' || coalesce(domain,'')),'C')) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "past_projects_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "ps_matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"problem_statement_id" uuid,
	"past_project_id" uuid NOT NULL,
	"score" real NOT NULL,
	"rank" integer NOT NULL,
	"why" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ps_matches_listing_project_uq" UNIQUE("listing_id","past_project_id")
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_id" text NOT NULL,
	"fail_count" integer DEFAULT 0 NOT NULL,
	"last_ok_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "user_milestone_done" (
	"user_id" text NOT NULL,
	"milestone_id" uuid NOT NULL,
	"done_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_milestone_done_user_id_milestone_id_pk" PRIMARY KEY("user_id","milestone_id")
);
--> statement-breakpoint
ALTER TABLE "listing_changes" ADD COLUMN "milestone_id" uuid;--> statement-breakpoint
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT "notification_prefs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ps_matches" ADD CONSTRAINT "ps_matches_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ps_matches" ADD CONSTRAINT "ps_matches_past_project_id_past_projects_id_fk" FOREIGN KEY ("past_project_id") REFERENCES "public"."past_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_milestone_done" ADD CONSTRAINT "user_milestone_done_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_milestone_done" ADD CONSTRAINT "user_milestone_done_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_requests_user_created_idx" ON "match_requests" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "milestones_due_at_idx" ON "milestones" USING btree ("due_at");--> statement-breakpoint
CREATE INDEX "milestones_user_idx" ON "milestones" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_status_send_after_idx" ON "notifications" USING btree ("status","send_after");--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "past_projects_search_gin" ON "past_projects" USING gin ("search");--> statement-breakpoint
CREATE INDEX "past_projects_tags_gin" ON "past_projects" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "past_projects_year_idx" ON "past_projects" USING btree ("year");--> statement-breakpoint
CREATE INDEX "ps_matches_listing_rank_idx" ON "ps_matches" USING btree ("listing_id","rank");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "listing_changes" ADD CONSTRAINT "listing_changes_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE set null ON UPDATE no action;