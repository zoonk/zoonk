-- CreateEnum
CREATE TYPE "AcademyCourseKind" AS ENUM ('idea', 'howTo');

-- AlterTable
ALTER TABLE "brand_pages" ADD COLUMN     "line" TEXT;

-- CreateTable
CREATE TABLE "academy_shelves" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "academy_shelves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academy_shelf_titles" (
    "shelf_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "academy_shelf_titles_pkey" PRIMARY KEY ("shelf_id","language")
);

-- CreateTable
CREATE TABLE "academy_courses" (
    "course_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "line" TEXT NOT NULL,
    "plan" JSONB NOT NULL,
    "original_id" UUID,
    "shelf_id" UUID,
    "kind" "AcademyCourseKind",
    "position" SMALLINT,
    "hidden_at" TIMESTAMP(3),
    "product_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "academy_courses_pkey" PRIMARY KEY ("course_id")
);

-- CreateTable
CREATE TABLE "academy_writes" (
    "product_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "status" "GenerationStatus" NOT NULL DEFAULT 'pending',
    "run_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "academy_writes_pkey" PRIMARY KEY ("product_id","language")
);

-- CreateIndex
CREATE INDEX "academy_shelves_organization_id_position_idx" ON "academy_shelves"("organization_id", "position");

-- CreateIndex
CREATE INDEX "academy_courses_shelf_id_position_idx" ON "academy_courses"("shelf_id", "position");

-- CreateIndex
CREATE INDEX "academy_courses_product_id_idx" ON "academy_courses"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "academy_courses_original_id_language_key" ON "academy_courses"("original_id", "language");

-- AddForeignKey
ALTER TABLE "academy_shelves" ADD CONSTRAINT "academy_shelves_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academy_shelf_titles" ADD CONSTRAINT "academy_shelf_titles_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "academy_shelves"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_original_id_fkey" FOREIGN KEY ("original_id") REFERENCES "academy_courses"("course_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "academy_shelves"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academy_writes" ADD CONSTRAINT "academy_writes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
