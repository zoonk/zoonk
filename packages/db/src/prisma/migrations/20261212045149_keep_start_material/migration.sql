-- AlterTable
ALTER TABLE "user_learning_profiles" ADD COLUMN     "start_revision" UUID,
ADD COLUMN     "start_source_ids" UUID[] DEFAULT ARRAY[]::UUID[];
