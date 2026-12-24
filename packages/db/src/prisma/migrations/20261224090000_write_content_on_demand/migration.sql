-- CreateEnum
CREATE TYPE "ContentPiece" AS ENUM ('classPlan', 'lessons');

-- CreateEnum
CREATE TYPE "ContentPayer" AS ENUM ('contract', 'trial', 'alone', 'zoonk');

-- CreateEnum
CREATE TYPE "ContentWritingState" AS ENUM ('writing', 'written', 'stopped');

-- AlterTable
ALTER TABLE "ai_calls" ADD COLUMN     "content_writing_id" UUID;

-- AlterTable
ALTER TABLE "organization_contracts" ADD COLUMN     "content_usd" INTEGER;

-- CreateTable
CREATE TABLE "content_writings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "item_id" UUID NOT NULL,
    "piece" "ContentPiece" NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "stage" "ContentStage",
    "grade_key" TEXT NOT NULL,
    "subject_key" TEXT NOT NULL,
    "minutes" SMALLINT NOT NULL,
    "state" "ContentWritingState" NOT NULL DEFAULT 'writing',
    "can_wait" BOOLEAN NOT NULL DEFAULT false,
    "tries" SMALLINT NOT NULL DEFAULT 0,
    "payer" "ContentPayer" NOT NULL,
    "organization_id" UUID,
    "subscription_id" UUID,
    "forecast_usd" DOUBLE PRECISION NOT NULL,
    "cost_usd" DOUBLE PRECISION,
    "saved" JSONB NOT NULL DEFAULT '{}',
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_writings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "content_writings_subscription_id_idx" ON "content_writings"("subscription_id");

-- CreateIndex
CREATE INDEX "content_writings_running_idx" ON "content_writings"("updated_at") WHERE (state = 'writing');

-- CreateIndex
CREATE UNIQUE INDEX "content_writings_piece_key" ON "content_writings"("item_id", "piece", "language", "stage") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "ai_calls_content_writing_id_idx" ON "ai_calls"("content_writing_id") WHERE (content_writing_id IS NOT NULL);

SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "teaching_plans" ADD COLUMN     "at_home_in" JSONB NOT NULL DEFAULT '{}';

RESET ROLE;
