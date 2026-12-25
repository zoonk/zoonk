-- AlterTable
ALTER TABLE "mistakes" ADD COLUMN     "conversation_id" UUID;

-- CreateIndex
CREATE INDEX "mistakes_conversation_id_idx" ON "mistakes"("conversation_id");

-- AddForeignKey
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "language_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
