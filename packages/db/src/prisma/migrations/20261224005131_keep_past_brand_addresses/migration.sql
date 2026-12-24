-- CreateTable
CREATE TABLE "brand_past_addresses" (
    "slug" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_past_addresses_pkey" PRIMARY KEY ("slug")
);

-- CreateIndex
CREATE INDEX "brand_past_addresses_organization_id_idx" ON "brand_past_addresses"("organization_id");

-- AddForeignKey
ALTER TABLE "brand_past_addresses" ADD CONSTRAINT "brand_past_addresses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- An early brand row without a website, page, people or content holds the name Zoonk's own page asks for.
DELETE FROM "organizations" "empty"
WHERE "empty"."slug" = 'zoonk'
  AND "empty"."domain" IS NULL
  AND "empty"."website" IS NULL
  AND "empty"."stripe_customer_id" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "brand_sites" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "members" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "courses" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "products" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "sources" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "goals" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "library_chapters" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "library_lessons" WHERE "organization_id" = "empty"."id")
  AND NOT EXISTS (SELECT 1 FROM "items" WHERE "organization_id" = "empty"."id");
