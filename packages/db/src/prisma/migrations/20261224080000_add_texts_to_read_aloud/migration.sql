SET ROLE zoonk_schools_owner;

CREATE TABLE "reading_texts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "key" TEXT NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author" TEXT,
    "source" TEXT,
    "words" INTEGER NOT NULL,
    "level" DOUBLE PRECISION NOT NULL,
    "measure" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reading_texts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "reading_texts_language_level_idx" ON "reading_texts"("language", "level");
CREATE UNIQUE INDEX "reading_texts_school_id_key_key" ON "reading_texts"("school_id", "key");

SELECT protect_school_table('reading_texts', is_library => TRUE);

RESET ROLE;
