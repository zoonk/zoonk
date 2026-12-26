ALTER TABLE "brand_periods" ADD COLUMN "pauses" timestamp(3)[] DEFAULT '{}'::timestamp(3)[] NOT NULL;--> statement-breakpoint
ALTER TABLE "brand_periods" DROP COLUMN "paused_at";--> statement-breakpoint
ALTER TABLE "brand_periods" DROP COLUMN "resumed_at";