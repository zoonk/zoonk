DROP INDEX "sentences_organization_id_target_language_sentence_key";
ALTER TABLE "sentences" ADD COLUMN "reading_key" text DEFAULT '' NOT NULL;
CREATE UNIQUE INDEX "sentences_organization_id_target_language_sentence_reading_key_key" ON "sentences" ("organization_id","target_language","sentence","reading_key");