-- CreateTable
CREATE TABLE "lesson_activity_drafts" (
    "lesson_id" UUID NOT NULL,
    "base" TEXT NOT NULL,
    "claim_expires_at" TIMESTAMP(3) NOT NULL,
    "draft" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lesson_activity_drafts_pkey" PRIMARY KEY ("lesson_id","base")
);
