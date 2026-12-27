ALTER TABLE "organization_contracts" ADD COLUMN "spends_from_id" uuid;--> statement-breakpoint
ALTER TABLE "content_writings" ALTER COLUMN "payer" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "school_ai_days" ALTER COLUMN "payer" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "ContentPayer";--> statement-breakpoint
CREATE TYPE "ContentPayer" AS ENUM('contract', 'trial', 'zoonk');--> statement-breakpoint
ALTER TABLE "content_writings" ALTER COLUMN "payer" SET DATA TYPE "ContentPayer" USING "payer"::"ContentPayer";--> statement-breakpoint
ALTER TABLE "school_ai_days" ALTER COLUMN "payer" SET DATA TYPE "ContentPayer" USING "payer"::"ContentPayer";