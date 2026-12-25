SET ROLE zoonk_schools_owner;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD COLUMN "photo_urls" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
RESET ROLE;
