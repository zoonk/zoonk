import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";

export type PlanInputRoots = { lessonIds?: readonly string[]; skillIds?: readonly string[] };

/** The plans that read these lessons or skills. Resolve before the writer deletes or reassigns them. */
export async function resolvePlanInputDependents(
  tx: TransactionClient,
  { lessonIds = [], skillIds = [] }: PlanInputRoots,
): Promise<string[]> {
  const { rows: plans } = await tx.execute<{ id: string }>(sql`
    WITH source_chapters(id) AS (
      SELECT chapter_id FROM chapter_lessons WHERE lesson_id = ANY(${sql.param([...lessonIds])}::uuid[])
    ), merged_skills AS (
      SELECT id, merged_into_id FROM skills
      WHERE id = ANY(${sql.param([...skillIds])}::uuid[]) OR merged_into_id = ANY(${sql.param([...skillIds])}::uuid[])
    ), source_skills(id) AS (
      SELECT unnest(${sql.param([...skillIds])}::uuid[])
      UNION SELECT id FROM merged_skills
      UNION SELECT merged_into_id FROM merged_skills WHERE merged_into_id IS NOT NULL
      UNION SELECT skill_id FROM lesson_skills WHERE lesson_id = ANY(${sql.param([...lessonIds])}::uuid[])
      UNION SELECT skill_id FROM chapter_skills WHERE chapter_id IN (SELECT id FROM source_chapters)
    )
    SELECT id FROM plans WHERE source_skill_ids && ARRAY(SELECT id FROM source_skills)
    UNION
    SELECT plan_id FROM plan_items WHERE skill_id IN (SELECT id FROM source_skills)
    UNION
    SELECT plan_id FROM plan_items WHERE lesson_id = ANY(${sql.param([...lessonIds])}::uuid[])
    ORDER BY id
  `);

  return plans.map(({ id }) => id);
}
