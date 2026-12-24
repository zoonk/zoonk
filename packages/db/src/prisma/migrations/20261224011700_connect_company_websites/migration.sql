-- AlterTable
ALTER TABLE "brand_documents" ADD COLUMN     "findings" JSONB,
ADD COLUMN     "is_main" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "proof" "BrandClaimProof",
ADD COLUMN     "proved_at" TIMESTAMP(3),
ADD COLUMN     "proved_domain" TEXT;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "website_document_id" UUID;

-- CreateIndex
CREATE INDEX "brand_documents_proved_domain_idx" ON "brand_documents"("proved_domain");

-- CreateIndex
CREATE INDEX "products_website_document_id_idx" ON "products"("website_document_id");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_website_document_id_fkey" FOREIGN KEY ("website_document_id") REFERENCES "brand_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The website each company's page was made from becomes the first of its websites. One that already
-- reads it for its lessons keeps that row and what it read.
UPDATE "brand_documents"
SET "is_main" = true
WHERE "id" IN (
  SELECT DISTINCT ON ("organizations"."id") "documents"."id"
  FROM "brand_sites"
  JOIN "organizations" ON "organizations"."id" = "brand_sites"."organization_id"
  JOIN "brand_documents" AS "documents" ON "documents"."organization_id" = "organizations"."id"
  WHERE "brand_sites"."state" = 'ready'
    AND "brand_sites"."removed_at" IS NULL
    AND "documents"."origin" = 'site'
    AND "documents"."audience" = 'public'
    AND "documents"."topic" = 'product'
    AND "documents"."archived_at" IS NULL
    AND regexp_replace(lower("documents"."url"), '^https?://(www\.)?|/+$', '', 'g') = "organizations"."domain"
  ORDER BY "organizations"."id", "documents"."created_at", "documents"."id"
);

-- For the rest it's a new one, due to be read whole.
INSERT INTO "brand_documents" ("organization_id", "origin", "title", "url", "state", "is_main", "next_read_at")
SELECT "organizations"."id", 'site', "organizations"."domain", 'https://' || "organizations"."domain", 'ready', true, now()
FROM "brand_sites"
JOIN "organizations" ON "organizations"."id" = "brand_sites"."organization_id"
WHERE "brand_sites"."state" = 'ready'
  AND "brand_sites"."removed_at" IS NULL
  AND "organizations"."domain" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "brand_documents"
    WHERE "brand_documents"."organization_id" = "organizations"."id" AND "brand_documents"."is_main"
  );

-- The products its page found there.
UPDATE "products"
SET "website_document_id" = "brand_documents"."id"
FROM "brand_documents", "sources"
WHERE "brand_documents"."organization_id" = "products"."organization_id"
  AND "brand_documents"."is_main"
  AND "sources"."id" = "products"."website_source_id"
  AND "sources"."identity_key" = 'brand-site:' || "products"."organization_id";
