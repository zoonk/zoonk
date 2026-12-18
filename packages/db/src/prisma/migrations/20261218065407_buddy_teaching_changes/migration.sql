-- CreateEnum
CREATE TYPE "TutorQuestionKind" AS ENUM ('why', 'define', 'difference', 'confirm', 'steps', 'table', 'codeExample', 'remember', 'onExam', 'other');

-- CreateEnum
CREATE TYPE "TutorFigureStatus" AS ENUM ('drawing', 'ready', 'failed');

-- CreateEnum
CREATE TYPE "TeachingChangeStatus" AS ENUM ('proposed', 'applied', 'undone');

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'draw_tutor_figure';

-- AlterEnum
ALTER TYPE "LessonScreenSuggestion" ADD VALUE 'comparison';

-- AlterTable
ALTER TABLE "lesson_questions" ADD COLUMN     "kind" "TutorQuestionKind";

-- CreateTable
CREATE TABLE "tutor_figures" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "question_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "step_id" UUID,
    "form" TEXT NOT NULL,
    "brief" TEXT,
    "status" "TutorFigureStatus" NOT NULL DEFAULT 'drawing',
    "content" JSONB,
    "model" TEXT,
    "prompt_version" TEXT,
    "run_id" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tutor_figures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_changes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "question_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "forms" TEXT[],
    "status" "TeachingChangeStatus" NOT NULL DEFAULT 'proposed',
    "saying_id" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teaching_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buddy_request_demand" (
    "kind" TEXT NOT NULL,
    "requests" INTEGER NOT NULL,

    CONSTRAINT "buddy_request_demand_pkey" PRIMARY KEY ("kind")
);

-- CreateIndex
CREATE UNIQUE INDEX "tutor_figures_question_id_key" ON "tutor_figures"("question_id");

-- CreateIndex
CREATE INDEX "tutor_figures_step_id_form_idx" ON "tutor_figures"("step_id", "form");

-- CreateIndex
CREATE INDEX "tutor_figures_user_id_idx" ON "tutor_figures"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "teaching_changes_question_id_key" ON "teaching_changes"("question_id");

-- CreateIndex
CREATE INDEX "teaching_changes_user_id_idx" ON "teaching_changes"("user_id");

-- CreateIndex
CREATE INDEX "teaching_changes_goal_id_idx" ON "teaching_changes"("goal_id");

-- CreateIndex
CREATE INDEX "teaching_changes_saying_id_idx" ON "teaching_changes"("saying_id");

-- AddForeignKey
ALTER TABLE "tutor_figures" ADD CONSTRAINT "tutor_figures_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "lesson_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tutor_figures" ADD CONSTRAINT "tutor_figures_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tutor_figures" ADD CONSTRAINT "tutor_figures_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "lesson_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_saying_id_fkey" FOREIGN KEY ("saying_id") REFERENCES "learner_sayings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
