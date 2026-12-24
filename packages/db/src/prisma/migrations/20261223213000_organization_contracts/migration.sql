-- CreateEnum
CREATE TYPE "ContractProduct" AS ENUM ('schools');

-- CreateEnum
CREATE TYPE "ContractState" AS ENUM ('asked', 'agreed', 'declined');

-- CreateEnum
CREATE TYPE "ContractPriceUnit" AS ENUM ('everyone', 'personMonth');

-- CreateTable
CREATE TABLE "organization_contracts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "product" "ContractProduct" NOT NULL,
    "state" "ContractState" NOT NULL DEFAULT 'asked',
    "organization_id" UUID,
    "covered_ids" UUID[],
    "asked_for" TEXT,
    "contact_name" TEXT,
    "contact_role" TEXT,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "people" INTEGER,
    "price" BIGINT,
    "price_unit" "ContractPriceUnit" NOT NULL DEFAULT 'everyone',
    "currency" VARCHAR(3),
    "starts_on" DATE,
    "ends_on" DATE,
    "pay_how" TEXT,
    "pay_every_months" SMALLINT,
    "order_number" TEXT,
    "file_url" TEXT,
    "file_name" TEXT,
    "notes" TEXT,
    "subscription_id" UUID,
    "given_by_id" UUID,
    "given_at" TIMESTAMP(3),
    "ended_by_id" UUID,
    "ended_at" TIMESTAMP(3),
    "ended_why" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_payments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "contract_id" UUID NOT NULL,
    "due_on" DATE NOT NULL,
    "amount" BIGINT,
    "paid_on" DATE,
    "file_url" TEXT,
    "file_name" TEXT,
    "said_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_contracts_subscription_id_key" ON "organization_contracts"("subscription_id");

-- CreateIndex
CREATE INDEX "organization_contracts_organization_id_idx" ON "organization_contracts"("organization_id");

-- CreateIndex
CREATE INDEX "organization_contracts_asked_idx" ON "organization_contracts"("product", "created_at") WHERE (state = 'asked');

-- CreateIndex
CREATE INDEX "contract_payments_open_idx" ON "contract_payments"("due_on") WHERE (paid_on IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "contract_payments_contract_id_due_on_key" ON "contract_payments"("contract_id", "due_on");

-- AddForeignKey
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_payments" ADD CONSTRAINT "contract_payments_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "organization_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
