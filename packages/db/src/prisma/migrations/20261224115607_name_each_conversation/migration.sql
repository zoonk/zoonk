SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "message_deliveries" ADD COLUMN     "talk_id" UUID NOT NULL DEFAULT uuidv7();

-- CreateIndex
CREATE INDEX "message_deliveries_talk_id_idx" ON "message_deliveries"("talk_id");

RESET ROLE;
