-- AlterEnum
ALTER TYPE "SchoolKeyKind" ADD VALUE 'reply';

-- A message's link proves itself, so no session holds one.
-- DropForeignKey
ALTER TABLE "school_sessions" DROP CONSTRAINT "school_sessions_school_id_delivery_id_fkey";

-- DropIndex
DROP INDEX "school_sessions_delivery_id_idx";

-- AlterTable
ALTER TABLE "school_sessions" DROP COLUMN "delivery_id";

SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN     "returned_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "meeting_slots" ADD COLUMN     "place" TEXT;

-- AlterTable
ALTER TABLE "message_deliveries" ADD COLUMN     "child_ids" UUID[] DEFAULT ARRAY[]::UUID[];

-- AlterTable
ALTER TABLE "school_messages" ADD COLUMN     "audience" JSONB,
ADD COLUMN     "from_family" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "school_messages_sender_id_created_at_idx" ON "school_messages"("sender_id", "created_at");

-- AddForeignKey
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_sender_id_fkey" FOREIGN KEY ("school_id", "sender_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

RESET ROLE;
