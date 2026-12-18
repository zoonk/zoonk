-- AlterEnum
ALTER TYPE "LibraryStepKind" ADD VALUE 'reply';

UPDATE "library_steps"
SET "retired_at" = CURRENT_TIMESTAMP, "clips_owed_at" = NULL
WHERE "kind" = 'activity' AND "retired_at" IS NULL
  AND "content"->>'template' = 'dialogueSimulator';

-- A mistake can outlive the step it copied. Keep its history without the retired replay.
UPDATE "mistakes"
SET "status" = 'fixed', "fixed_at" = COALESCE("fixed_at", CURRENT_TIMESTAMP),
    "updated_at" = CURRENT_TIMESTAMP, "snapshot" = "snapshot" - 'replay', "step_id" = NULL
WHERE "snapshot" #>> '{replay,lesson,step,content,template}' = 'dialogueSimulator'
   OR "step_id" IN (
     SELECT "id" FROM "library_steps"
     WHERE "kind" = 'activity' AND "content"->>'template' = 'dialogueSimulator'
   );
