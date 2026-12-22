-- CreateTable
CREATE TABLE "chapter_sources" (
    "chapter_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chapter_sources_pkey" PRIMARY KEY ("chapter_id","source_id")
);

-- CreateIndex
CREATE INDEX "chapter_sources_source_id_idx" ON "chapter_sources"("source_id");

-- AddForeignKey
ALTER TABLE "chapter_sources" ADD CONSTRAINT "chapter_sources_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapter_sources" ADD CONSTRAINT "chapter_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;
