/*
  Warnings:

  - You are about to drop the column `used_help` on the `language_conversations` table. All the data in the column will be lost.
  - Made the column `spoke` on table `language_conversations` required. This step will fail if there are existing NULL values in that column.
  - Made the column `unit_evidence` on table `language_conversations` required. This step will fail if there are existing NULL values in that column.

*/
-- Calls the running release starts from here on get both values.
ALTER TABLE "language_conversations" ALTER COLUMN "spoke" SET DEFAULT false,
ALTER COLUMN "unit_evidence" SET DEFAULT false;

UPDATE language_conversations
SET spoke = spoken_seconds > 0 OR cardinality(objectives_met) > 0
WHERE spoke IS NULL;

UPDATE language_conversations
SET unit_evidence = CASE
      WHEN kind IN ('practice', 'checkpoint') AND status = 'completed'
        AND jsonb_typeof(scenario->'objectives') = 'array'
      THEN jsonb_array_length(scenario->'objectives') > 0
        AND cardinality(objectives_met) >= ceil(jsonb_array_length(scenario->'objectives') * 0.7)
      ELSE false
    END
WHERE unit_evidence IS NULL;

-- AlterTable
ALTER TABLE "language_conversations" DROP COLUMN "used_help",
ALTER COLUMN "spoke" SET NOT NULL,
ALTER COLUMN "unit_evidence" SET NOT NULL;
