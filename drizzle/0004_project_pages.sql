ALTER TABLE "past_projects" ADD COLUMN "award" text;--> statement-breakpoint
ALTER TABLE "past_projects" ADD COLUMN "announcement" text;--> statement-breakpoint
ALTER TABLE "past_projects" ADD COLUMN "story" text;--> statement-breakpoint
ALTER TABLE "past_projects" ADD COLUMN "story_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "past_projects" ADD COLUMN "verified" text;--> statement-breakpoint
ALTER TABLE "past_projects" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "past_projects_hackathon_url_idx" ON "past_projects" USING btree ("hackathon_url");