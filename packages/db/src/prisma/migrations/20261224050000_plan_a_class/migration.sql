SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "class_sessions" ADD COLUMN     "item_ids" UUID[] DEFAULT ARRAY[]::UUID[],
ADD COLUMN     "planned_by_id" UUID,
ADD COLUMN     "seen_plan_id" UUID;

-- CreateTable
CREATE TABLE "own_lessons" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "subject_key" TEXT NOT NULL,
    "grade_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "item_id" UUID,
    "made_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "own_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "own_lessons_school_id_idx" ON "own_lessons"("school_id");

SELECT protect_school_table('own_lessons');

RESET ROLE;
