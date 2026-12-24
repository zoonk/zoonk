-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'write_academy';

-- AlterTable
ALTER TABLE "academy_courses" ADD COLUMN     "asked_id" UUID;

-- AlterTable
ALTER TABLE "brand_pages" ALTER COLUMN "question" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "academy_courses_asked_id_idx" ON "academy_courses"("asked_id");

-- AddForeignKey
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_asked_id_fkey" FOREIGN KEY ("asked_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;
