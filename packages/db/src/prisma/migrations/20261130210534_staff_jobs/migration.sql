-- CreateEnum
CREATE TYPE "StaffJobKind" AS ENUM ('lesson_activities');

-- CreateEnum
CREATE TYPE "StaffJobItemStatus" AS ENUM ('queued', 'running', 'drafted', 'skipped', 'failed');

-- AlterTable
ALTER TABLE "lesson_activity_drafts" ALTER COLUMN "claim_expires_at" DROP NOT NULL;

-- CreateTable
CREATE TABLE "staff_jobs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "kind" "StaffJobKind" NOT NULL,
    "proposer_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_job_items" (
    "job_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "StaffJobItemStatus" NOT NULL DEFAULT 'queued',
    "lane" INTEGER,
    "reason" TEXT,
    "source" TEXT,
    "cost_usd" DOUBLE PRECISION,

    CONSTRAINT "staff_job_items_pkey" PRIMARY KEY ("job_id","target_id")
);

-- CreateIndex
CREATE INDEX "staff_jobs_kind_ended_at_idx" ON "staff_jobs"("kind", "ended_at");

-- CreateIndex
CREATE INDEX "staff_jobs_kind_proposer_id_key_created_at_idx" ON "staff_jobs"("kind", "proposer_id", "key", "created_at");

-- CreateIndex
CREATE INDEX "staff_jobs_kind_created_at_idx" ON "staff_jobs"("kind", "created_at");

-- CreateIndex
CREATE INDEX "staff_job_items_job_id_status_position_idx" ON "staff_job_items"("job_id", "status", "position");

-- AddForeignKey
ALTER TABLE "staff_job_items" ADD CONSTRAINT "staff_job_items_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "staff_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
