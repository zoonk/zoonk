SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "enrollments" ADD COLUMN     "beside_id" UUID;

-- AlterTable
ALTER TABLE "person_notes" ADD COLUMN     "family_sees" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "enrollments_beside_id_idx" ON "enrollments"("beside_id");

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_class_id_beside_id_fkey" FOREIGN KEY ("school_id", "class_id", "beside_id") REFERENCES "enrollments"("school_id", "class_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

RESET ROLE;
