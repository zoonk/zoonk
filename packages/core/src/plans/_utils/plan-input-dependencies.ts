import "server-only";
import { type TransactionClient } from "@zoonk/db";

export type PlanInputRoots = { lessonIds?: readonly string[]; skillIds?: readonly string[] };

/** The plans that read these lessons or skills. Resolve before the writer deletes or reassigns them. */
export async function resolvePlanInputDependents(
  tx: TransactionClient,
  { lessonIds = [], skillIds = [] }: PlanInputRoots,
): Promise<string[]> {
  const plans = await tx.$queryRaw<{ id: string }[]>`
    WITH source_chapters(id) AS (
      SELECT chapter_id FROM chapter_lessons WHERE lesson_id = ANY(${[...lessonIds]}::uuid[])
    ), merged_skills AS (
      SELECT id, merged_into_id FROM skills
      WHERE id = ANY(${[...skillIds]}::uuid[]) OR merged_into_id = ANY(${[...skillIds]}::uuid[])
    ), source_skills(id) AS (
      SELECT unnest(${[...skillIds]}::uuid[])
      UNION SELECT id FROM merged_skills
      UNION SELECT merged_into_id FROM merged_skills WHERE merged_into_id IS NOT NULL
      UNION SELECT skill_id FROM lesson_skills WHERE lesson_id = ANY(${[...lessonIds]}::uuid[])
      UNION SELECT skill_id FROM chapter_skills WHERE chapter_id IN (SELECT id FROM source_chapters)
    )
    SELECT id FROM plans WHERE source_skill_ids && ARRAY(SELECT id FROM source_skills)
    UNION
    SELECT plan_id FROM plan_items WHERE skill_id IN (SELECT id FROM source_skills)
    UNION
    SELECT plan_id FROM plan_items WHERE lesson_id = ANY(${[...lessonIds]}::uuid[])
    ORDER BY id
  `;

  return plans.map(({ id }) => id);
}
