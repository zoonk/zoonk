ALTER TABLE "brand_attachments" DROP CONSTRAINT "brand_attachments_media_asset_id_fkey";--> statement-breakpoint
DROP INDEX "brand_attachments_media_asset_id_idx";--> statement-breakpoint
ALTER TABLE "brand_attachments" ADD COLUMN "batch_id" uuid;--> statement-breakpoint
ALTER TABLE "brand_attachments" ADD COLUMN "expires_at" timestamp(3);--> statement-breakpoint
ALTER TABLE "brand_attachments" DROP COLUMN "media_asset_id";--> statement-breakpoint
CREATE INDEX "brand_attachments_batch_id_idx" ON "brand_attachments" ("batch_id");--> statement-breakpoint
CREATE INDEX "brand_attachments_expires_at_idx" ON "brand_attachments" ("expires_at");