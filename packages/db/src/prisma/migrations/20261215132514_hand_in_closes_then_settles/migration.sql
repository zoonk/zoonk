-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'settle_mock';

-- AlterEnum
ALTER TYPE "MockExamStatus" ADD VALUE 'handedIn';

-- AlterTable
ALTER TABLE "mock_exams" ADD COLUMN     "verdicts" JSONB;

-- Each finished mock's grades, from the answers it recorded, so its review reads one place.
UPDATE "mock_exams" AS mock
SET "verdicts" = graded.verdicts
FROM (
  SELECT
    "mock_exam_id",
    jsonb_object_agg(
      "item_id"::text,
      jsonb_build_object('credit', CASE WHEN "is_correct" THEN 1 ELSE 0 END, 'isCorrect', "is_correct")
    ) AS verdicts
  FROM "attempts"
  WHERE "mock_exam_id" IS NOT NULL AND "item_id" IS NOT NULL
  GROUP BY "mock_exam_id"
) AS graded
WHERE mock."id" = graded."mock_exam_id" AND mock."status" = 'finished';
