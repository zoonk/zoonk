import "server-only";
import { type Sql, type TransactionClient, sql } from "@zoonk/db";

export type PlanInputRoots = {
  blueprintIds?: readonly string[];
  chapterIds?: readonly string[];
  courseIds?: readonly string[];
  lessonIds?: readonly string[];
  skillIds?: readonly string[];
};

/** The `source_lessons` and `source_skills` a write to these roots changes, for a `WITH` clause. */
export function planInputSources({
  chapterIds = [],
  lessonIds = [],
  skillIds = [],
}: PlanInputRoots): Sql {
  return sql`
    source_lessons(id) AS (
      SELECT unnest(${[...lessonIds]}::uuid[])
      UNION
      SELECT lesson_id FROM chapter_lessons WHERE chapter_id = ANY(${[...chapterIds]}::uuid[])
    ), source_chapters(id) AS (
      SELECT unnest(${[...chapterIds]}::uuid[])
      UNION
      SELECT chapter_id FROM chapter_lessons WHERE lesson_id IN (SELECT id FROM source_lessons)
    ), merged_skills AS (
      SELECT id, merged_into_id FROM skills
      WHERE id = ANY(${[...skillIds]}::uuid[]) OR merged_into_id = ANY(${[...skillIds]}::uuid[])
    ), source_skills(id) AS (
      SELECT unnest(${[...skillIds]}::uuid[])
      UNION SELECT id FROM merged_skills
      UNION SELECT merged_into_id FROM merged_skills WHERE merged_into_id IS NOT NULL
      UNION SELECT skill_id FROM lesson_skills WHERE lesson_id IN (SELECT id FROM source_lessons)
      UNION SELECT skill_id FROM chapter_skills WHERE chapter_id IN (SELECT id FROM source_chapters)
    )
  `;
}

/** Resolve references before a content writer deletes or reassigns them, inside its transaction. */
export async function resolvePlanInputDependents(
  tx: TransactionClient,
  roots: PlanInputRoots,
): Promise<string[]> {
  const {
    blueprintIds = [],
    chapterIds = [],
    courseIds = [],
    lessonIds = [],
    skillIds = [],
  } = roots;

  if ([blueprintIds, chapterIds, courseIds, lessonIds, skillIds].every((ids) => ids.length === 0)) {
    return [];
  }

  const plans = await tx.$queryRaw<{ id: string }[]>`
    WITH ${planInputSources(roots)}
    SELECT id FROM plans WHERE source_skill_ids && ARRAY(SELECT id FROM source_skills)
    UNION
    SELECT plan_id FROM plan_items WHERE skill_id IN (SELECT id FROM source_skills)
    UNION
    SELECT plan_id FROM plan_items WHERE lesson_id IN (SELECT id FROM source_lessons)
    UNION
    SELECT plan.id FROM plans AS plan JOIN goals AS goal ON goal.id = plan.goal_id
    WHERE goal.exam_blueprint_id = ANY(${[...blueprintIds]}::uuid[])
      OR goal.primary_course_id = ANY(${[...courseIds]}::uuid[])
    ORDER BY id
  `;

  return plans.map(({ id }) => id);
}
