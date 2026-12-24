SET ROLE zoonk_schools_owner;

-- CreateTable
CREATE TABLE "record_holds" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID,
    "why" TEXT NOT NULL,
    "asked_by" TEXT NOT NULL,
    "until" DATE NOT NULL,
    "made_by_id" UUID,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "record_holds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "record_holds_school_id_until_idx" ON "record_holds"("school_id", "until");

-- CreateIndex
CREATE INDEX "record_holds_person_id_idx" ON "record_holds"("person_id");

-- AddForeignKey
ALTER TABLE "record_holds" ADD CONSTRAINT "record_holds_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_holds" ADD CONSTRAINT "record_holds_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

SELECT protect_school_table('record_holds');

RESET ROLE;
