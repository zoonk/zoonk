ALTER TABLE "organizations" ADD COLUMN "topic_attempts" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "organizations" ADD COLUMN "topics_owed_at" timestamp(3) DEFAULT now();
ALTER TABLE "products" ADD COLUMN "word_attempts" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "products" ADD COLUMN "words_owed_at" timestamp(3) DEFAULT now();