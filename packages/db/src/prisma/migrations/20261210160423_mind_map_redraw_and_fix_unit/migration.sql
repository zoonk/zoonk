-- AlterEnum
ALTER TYPE "ContentFixUnit" ADD VALUE 'mind_map';

-- AlterTable
ALTER TABLE "mind_maps" ADD COLUMN     "redraw_attempts" SMALLINT NOT NULL DEFAULT 0,
ADD COLUMN     "redraw_owed_at" TIMESTAMP(3);
