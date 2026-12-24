SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "concerns" ADD COLUMN     "told" JSONB NOT NULL DEFAULT '[]';

RESET ROLE;
