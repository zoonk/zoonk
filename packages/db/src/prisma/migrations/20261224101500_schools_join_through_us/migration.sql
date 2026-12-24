-- Our team puts a school in its network, in Admin. A school doing it alone comes back when a screen needs it.
DROP FUNCTION agree_to_join(UUID, UUID);
DROP FUNCTION leave_network(UUID);

ALTER TABLE "schools" DROP CONSTRAINT "schools_asked_parent_id_fkey";
DROP INDEX "schools_asked_parent_id_idx";
ALTER TABLE "schools" DROP COLUMN "asked_parent_by", DROP COLUMN "asked_parent_id";

DROP TYPE "SchoolSide";
