SET ROLE zoonk_schools_owner;

-- CreateTable
CREATE TABLE "school_join_asks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "user_id" UUID NOT NULL,
    "asked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_join_asks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_join_asks_school_id_user_id_key" ON "school_join_asks"("school_id", "user_id");

-- AddForeignKey
ALTER TABLE "school_join_asks" ADD CONSTRAINT "school_join_asks_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

SELECT protect_school_table('school_join_asks');

RESET ROLE;
