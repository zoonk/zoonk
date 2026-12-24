-- A list nobody filled was null, which neither "is it empty" nor "does it have" finds.
ALTER TABLE "organization_contracts" ALTER COLUMN "covered_ids" SET DEFAULT ARRAY[]::UUID[];
UPDATE "organization_contracts" SET "covered_ids" = ARRAY[]::UUID[] WHERE "covered_ids" IS NULL;
