CREATE TYPE "ContractPaymentKind" AS ENUM('agreed', 'used');
ALTER TYPE "ContractState" ADD VALUE 'takenBack';
DROP INDEX "contract_payments_contract_id_due_on_key";
ALTER TABLE "contract_payments" ADD COLUMN "kind" "ContractPaymentKind";
-- Only copies made while this was being built have rows. One with no amount yet was never a payment.
DELETE FROM "contract_payments" WHERE "amount" IS NULL;
UPDATE "contract_payments" SET "kind" = CASE WHEN "amount" = "extra" THEN 'used' ELSE 'agreed' END::"ContractPaymentKind";
ALTER TABLE "contract_payments" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "organization_contracts" ADD COLUMN "ended_on" date;
ALTER TABLE "organization_contracts" ADD COLUMN "replaces_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;
ALTER TABLE "contract_payments" DROP COLUMN "extra";
ALTER TABLE "contract_payments" ALTER COLUMN "amount" SET NOT NULL;
CREATE UNIQUE INDEX "contract_payments_contract_id_kind_due_on_key" ON "contract_payments" ("contract_id","kind","due_on");