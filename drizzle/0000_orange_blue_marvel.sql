-- array_to_string is only STABLE; generated columns need IMMUTABLE. Safe for text[] inputs.
CREATE FUNCTION immutable_array_to_string(text[], text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT array_to_string($1, $2) $$;
--> statement-breakpoint
CREATE TYPE "public"."change_kind" AS ENUM('deadline_moved', 'round_added', 'results_posted', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."kind" AS ENUM('hackathon', 'event');--> statement-breakpoint
CREATE TYPE "public"."mode" AS ENUM('online', 'offline', 'hybrid');--> statement-breakpoint
CREATE TYPE "public"."source" AS ENUM('unstop', 'devfolio', 'devpost', 'hackerearth', 'manual');--> statement-breakpoint
CREATE TYPE "public"."stage" AS ENUM('saved', 'applied', 'shortlisted', 'accepted', 'rejected');--> statement-breakpoint
CREATE TABLE "account" (
	"userId" text NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"providerAccountId" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "account_provider_providerAccountId_pk" PRIMARY KEY("provider","providerAccountId")
);
--> statement-breakpoint
CREATE TABLE "heartbeats" (
	"name" text PRIMARY KEY NOT NULL,
	"last_ok_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"last_error" text,
	"duration_ms" integer
);
--> statement-breakpoint
CREATE TABLE "listing_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"field" text NOT NULL,
	"old" text,
	"new" text,
	"kind" "change_kind" NOT NULL,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "kind" DEFAULT 'hackathon' NOT NULL,
	"source" "source" NOT NULL,
	"external_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"image_url" text,
	"organizer" text,
	"prize_text" text,
	"prize_usd" integer,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"domains" text[] DEFAULT '{}'::text[] NOT NULL,
	"mode" "mode",
	"location" text,
	"city" text,
	"country" text,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"participants" integer,
	"registration_deadline" timestamp with time zone,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"winners_announced" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"content_hash" text,
	"analysis_status" text DEFAULT 'pending' NOT NULL,
	"analyzed_at" timestamp with time zone,
	"search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(title,'')),'A') || setweight(to_tsvector('english', coalesce(organizer,'') || ' ' || immutable_array_to_string(tags,' ') || ' ' || immutable_array_to_string(domains,' ')),'B') || setweight(to_tsvector('english', coalesce(description,'')),'C')) STORED,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listings_source_external_id_uq" UNIQUE("source","external_id")
);
--> statement-breakpoint
CREATE TABLE "scrape_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job" text NOT NULL,
	"source" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"count" integer,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"sessionToken" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"expires" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_listings" (
	"user_id" text NOT NULL,
	"listing_id" uuid NOT NULL,
	"stage" "stage" DEFAULT 'saved' NOT NULL,
	"notes" text,
	"chat_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_listings_user_id_listing_id_pk" PRIMARY KEY("user_id","listing_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"email" text,
	"emailVerified" timestamp,
	"image" text,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verificationToken" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp NOT NULL,
	CONSTRAINT "verificationToken_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_changes" ADD CONSTRAINT "listing_changes_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_listings" ADD CONSTRAINT "user_listings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_listings" ADD CONSTRAINT "user_listings_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_changes_listing_detected_idx" ON "listing_changes" USING btree ("listing_id","detected_at");--> statement-breakpoint
CREATE INDEX "listings_search_gin" ON "listings" USING gin ("search");--> statement-breakpoint
CREATE INDEX "listings_tags_gin" ON "listings" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "listings_registration_deadline_idx" ON "listings" USING btree ("registration_deadline");--> statement-breakpoint
CREATE INDEX "listings_ends_at_idx" ON "listings" USING btree ("ends_at");--> statement-breakpoint
CREATE INDEX "listings_created_by_idx" ON "listings" USING btree ("created_by");