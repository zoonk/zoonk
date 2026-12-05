-- CreateEnum
CREATE TYPE "SpokenTakeSurface" AS ENUM ('lesson', 'replay', 'review');

-- CreateEnum
CREATE TYPE "SpokenTakeLabel" AS ENUM ('understandable', 'not_understandable', 'unusable');

-- CreateTable
CREATE TABLE "spoken_takes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "surface" "SpokenTakeSurface" NOT NULL,
    "question_id" UUID NOT NULL,
    "lesson_id" UUID,
    "practice_block_id" UUID,
    "round_id" UUID,
    "context" JSONB NOT NULL,
    "audio_sha256" CHAR(64) NOT NULL,
    "media_type" VARCHAR(64) NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "user_language" VARCHAR(10) NOT NULL,
    "target_text" TEXT NOT NULL,
    "focus_word" TEXT,
    "transcript" TEXT NOT NULL,
    "words" JSONB NOT NULL,
    "disputed_at" TIMESTAMP(3),
    "shared_at" TIMESTAMP(3),
    "recording_url" TEXT,
    "label" "SpokenTakeLabel",
    "flagged_words" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "unscored_words" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "labeled_at" TIMESTAMP(3),
    "labeled_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spoken_takes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "spoken_takes_user_id_surface_idx" ON "spoken_takes"("user_id", "surface");

-- CreateIndex
CREATE INDEX "spoken_takes_disputed_at_created_at_idx" ON "spoken_takes"("disputed_at", "created_at");

-- CreateIndex
CREATE INDEX "spoken_takes_labeled_by_id_idx" ON "spoken_takes"("labeled_by_id");

-- AddForeignKey
ALTER TABLE "spoken_takes" ADD CONSTRAINT "spoken_takes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spoken_takes" ADD CONSTRAINT "spoken_takes_labeled_by_id_fkey" FOREIGN KEY ("labeled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
