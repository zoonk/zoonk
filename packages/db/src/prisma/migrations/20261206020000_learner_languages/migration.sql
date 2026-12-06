-- CreateEnum
CREATE TYPE "ReadingScript" AS ENUM ('Cyrl', 'Latn');

-- CreateTable
CREATE TABLE "learner_languages" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "language" TEXT NOT NULL,
    "reading_script" "ReadingScript" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_languages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "learner_languages_user_id_language_key" ON "learner_languages"("user_id", "language");

-- AddForeignKey
ALTER TABLE "learner_languages" ADD CONSTRAINT "learner_languages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
