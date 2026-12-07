-- CreateTable
CREATE TABLE "data_tables" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "request_key" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "publication" TEXT NOT NULL,
    "title" TEXT,
    "measure" TEXT NOT NULL,
    "population" TEXT,
    "geography" TEXT,
    "period" TEXT NOT NULL,
    "unit" TEXT,
    "language" VARCHAR(10) NOT NULL,
    "url" TEXT,
    "source_id" UUID,
    "source_hash" TEXT,
    "cells" JSONB,
    "observations" JSONB,
    "checked_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_lesson_data_tables" (
    "lesson_id" UUID NOT NULL,
    "data_table_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_lesson_data_tables_pkey" PRIMARY KEY ("lesson_id","data_table_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "data_tables_request_key_key" ON "data_tables"("request_key");

-- CreateIndex
CREATE INDEX "data_tables_source_id_idx" ON "data_tables"("source_id");

-- CreateIndex
CREATE INDEX "library_lesson_data_tables_data_table_id_idx" ON "library_lesson_data_tables"("data_table_id");

-- AddForeignKey
ALTER TABLE "data_tables" ADD CONSTRAINT "data_tables_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_lesson_data_tables" ADD CONSTRAINT "library_lesson_data_tables_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_lesson_data_tables" ADD CONSTRAINT "library_lesson_data_tables_data_table_id_fkey" FOREIGN KEY ("data_table_id") REFERENCES "data_tables"("id") ON DELETE CASCADE ON UPDATE CASCADE;
