-- AlterEnum
ALTER TYPE "ContentPiece" ADD VALUE 'writingTask';

SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "curriculum_items" ADD COLUMN     "is_writing" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "writing_tasks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "item_id" UUID NOT NULL,
    "stage" "ContentStage",
    "language" VARCHAR(10) NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "checks" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "writing_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "writing_tasks_version_key" ON "writing_tasks"("school_id", "item_id", "stage", "language", "version") NULLS NOT DISTINCT;

SELECT protect_school_table('writing_tasks', is_library => TRUE);

RESET ROLE;
