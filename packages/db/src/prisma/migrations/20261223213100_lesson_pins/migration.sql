-- CreateTable
CREATE TABLE "lesson_pins" (
    "lesson_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lesson_pins_pkey" PRIMARY KEY ("lesson_id","version")
);

-- CreateIndex
CREATE INDEX "lesson_pins_until_idx" ON "lesson_pins"("until");
