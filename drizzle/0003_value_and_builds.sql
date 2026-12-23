CREATE TYPE "public"."build_state" AS ENUM('building', 'blocked', 'finished');--> statement-breakpoint
ALTER TYPE "public"."notif_type" ADD VALUE 'build';--> statement-breakpoint
ALTER TYPE "public"."source" ADD VALUE 'mlh';--> statement-breakpoint
ALTER TYPE "public"."source" ADD VALUE 'hackclub';--> statement-breakpoint
ALTER TYPE "public"."source" ADD VALUE 'meetup';--> statement-breakpoint
ALTER TYPE "public"."source" ADD VALUE 'luma';--> statement-breakpoint
ALTER TYPE "public"."source" ADD VALUE 'watchlist';--> statement-breakpoint
CREATE TABLE "build_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"build_id" uuid NOT NULL,
	"percent" smallint NOT NULL,
	"state" "build_state" NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"goal" text,
	"listing_id" uuid,
	"percent" smallint DEFAULT 0 NOT NULL,
	"state" "build_state" DEFAULT 'building' NOT NULL,
	"done" text[] DEFAULT '{}'::text[] NOT NULL,
	"in_progress" text[] DEFAULT '{}'::text[] NOT NULL,
	"next" text[] DEFAULT '{}'::text[] NOT NULL,
	"blockers" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "builds_user_key_uq" UNIQUE("user_id","key")
);
--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "listing_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "detail" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "prize_inr" integer;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "career" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "opens_expected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "value_score" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "value_tier" text DEFAULT 'hidden' NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "value_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "value_flags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "ai" jsonb;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "analyzed_hash" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "dup_of" uuid;--> statement-breakpoint
ALTER TABLE "build_updates" ADD CONSTRAINT "build_updates_build_id_builds_id_fk" FOREIGN KEY ("build_id") REFERENCES "public"."builds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "build_updates_build_created_idx" ON "build_updates" USING btree ("build_id","created_at");--> statement-breakpoint
CREATE INDEX "listings_kind_value_idx" ON "listings" USING btree ("kind","value_tier","value_score");