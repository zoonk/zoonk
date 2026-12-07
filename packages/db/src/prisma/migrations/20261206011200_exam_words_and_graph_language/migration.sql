/*
  Warnings:

  - A unique constraint covering the columns `[exam_blueprint_id,language]` on the table `exam_skill_graphs` will be added. If there are existing duplicate values, this will fail.

*/
-- The previous release still writes one graph per blueprint until its table becomes a view.

-- AlterTable
ALTER TABLE "exam_skill_graphs" ADD COLUMN     "language" VARCHAR(10);

-- Every graph kept so far was written in its notice's language.
UPDATE "exam_skill_graphs" AS graph
SET "language" = blueprint."language"
FROM "exam_blueprints" AS blueprint
WHERE blueprint."id" = graph."exam_blueprint_id";

-- CreateTable
CREATE TABLE "exam_blueprint_words" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "exam_blueprint_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "words" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_blueprint_words_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_blueprint_words_exam_blueprint_id_language_key" ON "exam_blueprint_words"("exam_blueprint_id", "language");

-- CreateIndex
CREATE UNIQUE INDEX "exam_skill_graphs_exam_blueprint_id_language_key" ON "exam_skill_graphs"("exam_blueprint_id", "language");

-- AddForeignKey
ALTER TABLE "exam_blueprint_words" ADD CONSTRAINT "exam_blueprint_words_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;
