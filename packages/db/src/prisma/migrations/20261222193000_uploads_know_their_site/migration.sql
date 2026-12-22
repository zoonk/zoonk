-- AlterTable
ALTER TABLE "learner_sources" ADD COLUMN     "organization_ids" UUID[] DEFAULT ARRAY[]::UUID[];
