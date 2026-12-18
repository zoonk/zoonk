-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "questions_later_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "onboarding_missions" (
    "user_id" UUID NOT NULL,
    "done" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "skipped" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "onboarding_missions_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "onboarding_missions" ADD CONSTRAINT "onboarding_missions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
