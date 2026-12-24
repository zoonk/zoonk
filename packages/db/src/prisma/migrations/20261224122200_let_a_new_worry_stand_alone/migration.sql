SET ROLE zoonk_schools_owner;

-- DropIndex
DROP INDEX "concerns_open_key";

-- CreateIndex
CREATE UNIQUE INDEX "concerns_open_key" ON "concerns"("person_id", "why") WHERE (closed_at IS NULL AND next_step IS NULL);

RESET ROLE;
