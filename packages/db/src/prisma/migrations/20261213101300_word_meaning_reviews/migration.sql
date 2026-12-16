-- CreateTable
CREATE TABLE "word_meaning_reviews" (
    "user_id" UUID NOT NULL,
    "word_id" UUID NOT NULL,
    "user_language" VARCHAR(10) NOT NULL,
    "meaning" TEXT NOT NULL,
    "stage" SMALLINT NOT NULL,
    "due_on" DATE NOT NULL,
    "last_reviewed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "word_meaning_reviews_pkey" PRIMARY KEY ("user_id","word_id","user_language","meaning")
);

-- CreateIndex
CREATE INDEX "word_meaning_reviews_word_id_idx" ON "word_meaning_reviews"("word_id");

-- AddForeignKey
ALTER TABLE "word_meaning_reviews" ADD CONSTRAINT "word_meaning_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
