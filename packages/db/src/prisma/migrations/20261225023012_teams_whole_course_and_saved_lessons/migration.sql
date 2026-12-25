-- AlterTable
ALTER TABLE "teams_own_parts" ALTER COLUMN "lesson_version" DROP NOT NULL;

-- CreateTable
CREATE TABLE "teams_saved_lessons" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "training_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_saved_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "teams_saved_lessons_organization_id_idx" ON "teams_saved_lessons"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_saved_lessons_key" ON "teams_saved_lessons"("user_id", "organization_id", "training_id", "lesson_id");

-- AddForeignKey
ALTER TABLE "teams_saved_lessons" ADD CONSTRAINT "teams_saved_lessons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
