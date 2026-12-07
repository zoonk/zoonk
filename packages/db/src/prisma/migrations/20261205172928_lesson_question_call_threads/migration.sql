/*
  Warnings:

  - A unique constraint covering the columns `[user_id,language_conversation_id]` on the table `lesson_question_threads` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "LessonQuestionContextKind" ADD VALUE 'call';

-- AlterEnum
ALTER TYPE "TutorThreadKind" ADD VALUE 'call';

-- AlterTable
ALTER TABLE "lesson_question_threads" ADD COLUMN     "language_conversation_id" UUID;

-- CreateIndex
CREATE INDEX "lesson_question_threads_language_conversation_id_idx" ON "lesson_question_threads"("language_conversation_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_question_threads_user_id_language_conversation_id_key" ON "lesson_question_threads"("user_id", "language_conversation_id");

-- AddForeignKey
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_language_conversation_id_fkey" FOREIGN KEY ("language_conversation_id") REFERENCES "language_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
