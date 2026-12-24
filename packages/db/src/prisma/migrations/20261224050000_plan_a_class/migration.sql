SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "class_sessions" ADD COLUMN     "item_ids" UUID[] DEFAULT ARRAY[]::UUID[],
ADD COLUMN     "planned_by_id" UUID,
ADD COLUMN     "seen_plan_id" UUID;

-- DropForeignKey
ALTER TABLE "curriculum_item_lessons" DROP CONSTRAINT "curriculum_item_lessons_school_id_item_id_fkey";

RESET ROLE;
