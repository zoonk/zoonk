-- CreateTable
CREATE TABLE "ai_failure_dismissals" (
    "workflow" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "run" TEXT NOT NULL,
    "dismissed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_failure_dismissals_pkey" PRIMARY KEY ("workflow","target_id","run")
);
