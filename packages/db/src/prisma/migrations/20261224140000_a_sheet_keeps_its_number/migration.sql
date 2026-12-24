SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "works" ADD COLUMN     "sheet" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "works_assignment_id_sheet_key" ON "works"("assignment_id", "sheet");

RESET ROLE;
