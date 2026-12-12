-- CreateTable
CREATE TABLE "mistake_practice_rounds" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "local_date" DATE NOT NULL,
    "mistake_ids" UUID[],
    "seen_lesson_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "steps" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "mistake_practice_rounds_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mistake_practice_one_open" ON "mistake_practice_rounds"("user_id", "scope") WHERE (ended_at IS NULL);

-- AddForeignKey
ALTER TABLE "mistake_practice_rounds" ADD CONSTRAINT "mistake_practice_rounds_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
