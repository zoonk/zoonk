-- CreateEnum
CREATE TYPE "SourceLookupKind" AS ENUM ('law', 'guideline');

-- DropForeignKey
ALTER TABLE "law_lookups" DROP CONSTRAINT "law_lookups_source_id_fkey";

-- AlterTable
ALTER TABLE "library_lesson_sources" ADD COLUMN     "search_terms" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "sources" ADD COLUMN     "replaced_by_id" UUID;

-- CreateTable
CREATE TABLE "source_lookups" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "kind" "SourceLookupKind" NOT NULL,
    "issuer" TEXT NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "name" TEXT NOT NULL,
    "source_id" UUID,
    "search_plan" JSONB,
    "checked_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "source_lookups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "source_lookups_source_id_idx" ON "source_lookups"("source_id");

-- CreateIndex
CREATE UNIQUE INDEX "source_lookups_kind_issuer_language_name_key" ON "source_lookups"("kind", "issuer", "language", "name");

-- CreateIndex
CREATE INDEX "sources_replaced_by_id_idx" ON "sources"("replaced_by_id");

-- AddForeignKey
ALTER TABLE "sources" ADD CONSTRAINT "sources_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_lookups" ADD CONSTRAINT "source_lookups_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Carry the law lookups over, so lessons don't search again for laws looked up in the last 30 days.
INSERT INTO "source_lookups" ("kind", "issuer", "language", "name", "source_id", "checked_at", "created_at", "updated_at")
SELECT 'law', "country", "language", "name", "source_id", "checked_at", "created_at", "updated_at"
FROM "law_lookups"
ON CONFLICT ("kind", "issuer", "language", "name") DO NOTHING;

-- A source a lesson is written from, or a practice question still in use was written from, is checked
-- whether or not a goal is active: checks stopped for having no learners start again.
UPDATE "sources" AS s
SET "next_check_at" = CURRENT_TIMESTAMP
WHERE s."next_check_at" IS NULL
  AND s."url" IS NOT NULL
  AND s."structure"->>'topic' IN ('regulation', 'data', 'dataArtifact', 'software')
  AND (
    EXISTS (SELECT 1 FROM "library_lesson_sources" AS ls WHERE ls."source_id" = s."id")
    OR EXISTS (
      SELECT 1 FROM "items" AS i WHERE i."source_id" = s."id" AND i."retired_at" IS NULL
    )
  );
