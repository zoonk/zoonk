SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "term_results" ADD COLUMN "first_seen_at" TIMESTAMP(3);

RESET ROLE;
