-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "instrument" VARCHAR(20);

-- CreateIndex
CREATE UNIQUE INDEX "courses_instrument_language_key" ON "courses"("instrument", "language");

