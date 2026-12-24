-- AlterEnum
ALTER TYPE "AbsenceState" ADD VALUE 'toRead' BEFORE 'explained';

SET ROLE zoonk_schools_owner;

-- DropIndex
DROP INDEX "absences_open_alarm_key";

-- DropIndex
DROP INDEX "absences_person_id_starts_on_key";

-- DropIndex
DROP INDEX "absences_school_id_starts_on_idx";

-- DropIndex
DROP INDEX "school_messages_school_id_absence_id_key";

-- AlterTable
ALTER TABLE "absences" RENAME COLUMN "starts_on" TO "day";
ALTER TABLE "absences" DROP COLUMN "alarmed_at",
DROP COLUMN "closed_at",
DROP COLUMN "ends_on",
DROP COLUMN "words";

-- CreateIndex
CREATE INDEX "absences_school_id_day_idx" ON "absences"("school_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "absences_person_id_day_key" ON "absences"("person_id", "day");

-- CreateIndex
CREATE INDEX "school_messages_absence_id_idx" ON "school_messages"("absence_id");

RESET ROLE;
