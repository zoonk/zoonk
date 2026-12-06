-- AlterTable
ALTER TABLE "exam_blueprint_words" ADD COLUMN     "repaired_goal_ids" UUID[] DEFAULT ARRAY[]::UUID[];
