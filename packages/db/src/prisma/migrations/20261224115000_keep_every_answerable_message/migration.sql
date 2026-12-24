-- AlterTable
ALTER TABLE "school_keys" ADD COLUMN     "phone" TEXT;

-- CreateIndex
CREATE INDEX "school_keys_phone_idx" ON "school_keys"("phone");
