-- AlterTable
ALTER TABLE "certificates" ADD COLUMN     "holder_id" UUID,
ADD COLUMN     "issuer_id" UUID,
ADD COLUMN     "issuer_name" TEXT,
ADD COLUMN     "public_name" TEXT,
ALTER COLUMN "user_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "is_training" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "certificates_issuer_id_idx" ON "certificates"("issuer_id");

-- CreateIndex
CREATE UNIQUE INDEX "certificates_holder_id_kind_key_key" ON "certificates"("holder_id", "kind", "key");

-- A school reads and gives its own, and only the name on one can change: a certificate is never taken back.
ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON certificates FOR SELECT TO zoonk_schools
  USING (issuer_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_insert ON certificates FOR INSERT TO zoonk_schools
  WITH CHECK (user_id IS NULL AND issuer_id = (SELECT current_setting('app.school_id')::uuid));
CREATE POLICY school_update ON certificates FOR UPDATE TO zoonk_schools
  USING (issuer_id = (SELECT current_setting('app.school_id')::uuid))
  WITH CHECK (issuer_id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT, INSERT, UPDATE (public_name) ON certificates TO zoonk_schools;

SET ROLE zoonk_schools_owner;

-- CreateTable
CREATE TABLE "training_lessons" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "place" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "training_lessons_school_id_person_id_idx" ON "training_lessons"("school_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "training_lessons_person_id_lesson_id_key" ON "training_lessons"("person_id", "lesson_id");

-- AddForeignKey
ALTER TABLE "training_lessons" ADD CONSTRAINT "training_lessons_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

SELECT protect_school_table('training_lessons');

RESET ROLE;
