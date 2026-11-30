-- CreateEnum
CREATE TYPE "LessonActivityItemStatus" AS ENUM ('queued', 'running', 'drafted', 'skipped', 'failed');

-- AlterTable
ALTER TABLE "lesson_activity_drafts" ALTER COLUMN "claim_expires_at" DROP NOT NULL;

-- CreateTable
CREATE TABLE "lesson_activity_jobs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "proposer_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lesson_activity_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_activity_job_items" (
    "job_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "LessonActivityItemStatus" NOT NULL DEFAULT 'queued',
    "lane" INTEGER,
    "reason" TEXT,
    "base" TEXT,
    "cost_usd" DOUBLE PRECISION,

    CONSTRAINT "lesson_activity_job_items_pkey" PRIMARY KEY ("job_id","lesson_id")
);

-- CreateIndex
CREATE INDEX "lesson_activity_jobs_proposer_id_key_created_at_idx" ON "lesson_activity_jobs"("proposer_id", "key", "created_at");

-- CreateIndex
CREATE INDEX "lesson_activity_jobs_created_at_idx" ON "lesson_activity_jobs"("created_at");

-- CreateIndex
CREATE INDEX "lesson_activity_job_items_job_id_status_position_idx" ON "lesson_activity_job_items"("job_id", "status", "position");

-- AddForeignKey
ALTER TABLE "lesson_activity_job_items" ADD CONSTRAINT "lesson_activity_job_items_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "lesson_activity_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
