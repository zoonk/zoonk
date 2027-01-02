ALTER TABLE "teams_messages" ADD COLUMN "claimed_at" timestamp(3);--> statement-breakpoint
ALTER TABLE "teams_messages" ADD COLUMN "refused_at" timestamp(3);--> statement-breakpoint
ALTER TABLE "teams_messages" ADD COLUMN "unsure_tries" smallint DEFAULT 0 NOT NULL;