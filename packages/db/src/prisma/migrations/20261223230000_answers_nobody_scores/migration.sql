-- AlterEnum
ALTER TYPE "AnswerVerdict" ADD VALUE 'practice';

-- A question keeps the skill it was given with. A school's answer reads what that skill is called now.
GRANT SELECT (id, merged_into_id) ON skills TO zoonk_schools;
