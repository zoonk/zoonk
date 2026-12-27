ALTER TYPE "ContentFixUnit" ADD VALUE 'lesson_icon' BEFORE 'brand_page';
ALTER TABLE "lesson_icons" ALTER COLUMN "description" DROP NOT NULL;