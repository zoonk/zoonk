ALTER TABLE "brand_handovers" ADD COLUMN "archived_goal_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "brand_handovers" ADD COLUMN "completed_goal_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "brand_sites" ADD COLUMN "jobs_saved_at" timestamp(3);