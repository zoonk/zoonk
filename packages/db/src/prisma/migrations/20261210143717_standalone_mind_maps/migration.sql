-- CreateEnum
CREATE TYPE "LearnerMindMapStatus" AS ENUM ('reading', 'linked', 'refused', 'notDrawn', 'failed');

-- CreateEnum
CREATE TYPE "LearnerMindMapOrigin" AS ENUM ('made', 'reused', 'saved');

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'make_mind_map';

-- AlterTable
ALTER TABLE "chapter_mind_maps" ADD COLUMN     "image_checked_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "mind_maps" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "language" VARCHAR(10) NOT NULL,
    "identity_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "normalized_title" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "visibility" "LibraryVisibility" NOT NULL,
    "owner_id" UUID,
    "slug" TEXT,
    "listable" BOOLEAN NOT NULL DEFAULT false,
    "listed_at" TIMESTAMP(3),
    "share_code" TEXT,
    "chapter_id" UUID,
    "status" "GenerationStatus" NOT NULL DEFAULT 'pending',
    "run_id" TEXT,
    "structure" JSONB,
    "image_url" TEXT,
    "image_width" INTEGER,
    "image_height" INTEGER,
    "thumbnail_url" TEXT,
    "image_checked_at" TIMESTAMP(3),
    "model" TEXT,
    "image_model" TEXT,
    "prompt_version" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mind_maps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learner_mind_maps" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "client_key" TEXT NOT NULL,
    "input_hash" TEXT NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "words" TEXT,
    "source_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "status" "LearnerMindMapStatus" NOT NULL DEFAULT 'reading',
    "origin" "LearnerMindMapOrigin" NOT NULL DEFAULT 'made',
    "run_id" TEXT,
    "title" TEXT,
    "near_map_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "mind_map_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_mind_maps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mind_maps_slug_key" ON "mind_maps"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "mind_maps_share_code_key" ON "mind_maps"("share_code");

-- CreateIndex
CREATE UNIQUE INDEX "mind_maps_chapter_id_key" ON "mind_maps"("chapter_id");

-- CreateIndex
CREATE INDEX "mind_maps_owner_id_idx" ON "mind_maps"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "mind_maps_identity_key_language_key" ON "mind_maps"("identity_key", "language");

-- CreateIndex
CREATE INDEX "learner_mind_maps_user_id_created_at_idx" ON "learner_mind_maps"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "learner_mind_maps_mind_map_id_idx" ON "learner_mind_maps"("mind_map_id");

-- CreateIndex
CREATE UNIQUE INDEX "learner_mind_maps_user_id_client_key_key" ON "learner_mind_maps"("user_id", "client_key");

-- AddForeignKey
ALTER TABLE "mind_maps" ADD CONSTRAINT "mind_maps_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_mind_maps" ADD CONSTRAINT "learner_mind_maps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_mind_maps" ADD CONSTRAINT "learner_mind_maps_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Public maps' text search, which a request for a map searches before it draws a new one.
CREATE INDEX mind_maps_search_idx ON public.mind_maps USING gin (public.library_search_vector((language)::text, ARRAY[title, normalized_title, scope])) WHERE (visibility = 'public'::public."LibraryVisibility");

-- A chapter map's run checks its picture within minutes of showing it and removes one that fails
-- twice, so a finished map that still has its picture an hour later passed its check.
UPDATE chapter_mind_maps
SET image_checked_at = COALESCE(generated_at, updated_at)
WHERE image_url IS NOT NULL
  AND status = 'completed'
  AND redraw_owed_at IS NULL
  AND updated_at < now() - interval '1 hour';
