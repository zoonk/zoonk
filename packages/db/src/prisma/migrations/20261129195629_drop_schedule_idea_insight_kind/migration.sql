-- AlterEnum
BEGIN;
-- A study time suggestion an older release saved says nothing now, like a check that found nothing.
UPDATE "memory_insights" SET "kind" = NULL, "message" = NULL, "payload" = '{}' WHERE "kind" = 'schedule_idea';
CREATE TYPE "MemoryInsightKind_new" AS ENUM ('tip', 'plan_change');
ALTER TABLE "memory_insights" ALTER COLUMN "kind" TYPE "MemoryInsightKind_new" USING ("kind"::text::"MemoryInsightKind_new");
ALTER TYPE "MemoryInsightKind" RENAME TO "MemoryInsightKind_old";
ALTER TYPE "MemoryInsightKind_new" RENAME TO "MemoryInsightKind";
DROP TYPE "public"."MemoryInsightKind_old";
COMMIT;
