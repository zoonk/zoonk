-- DropIndex
DROP INDEX "courses_is_published_language_user_count_id_idx";

-- CreateIndex
CREATE INDEX "courses_is_published_language_created_at_id_idx" ON "courses"("is_published", "language", "created_at", "id");
