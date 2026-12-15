import "server-only";
import { type TransactionClient } from "@zoonk/db";

export type PlanInputRoots = {
  blueprintIds?: readonly string[];
  chapterIds?: readonly string[];
  courseIds?: readonly string[];
  lessonIds?: readonly string[];
  skillIds?: readonly string[];
};

type PlanInputSources = { lessonIds: string[]; skillIds: string[] };

export async function loadPlanInputSources(
  tx: TransactionClient,
  { chapterIds = [], lessonIds = [], skillIds = [] }: PlanInputRoots,
): Promise<PlanInputSources> {
  if (chapterIds.length === 0 && lessonIds.length === 0 && skillIds.length === 0) {
    return { lessonIds: [], skillIds: [] };
  }

  const [sources] = await tx.$queryRaw<[PlanInputSources]>`
    WITH source_lessons(id) AS (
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
    SELECT ARRAY(SELECT id FROM source_lessons) AS "lessonIds",
           ARRAY(SELECT id FROM source_skills) AS "skillIds"
  `;

  return sources;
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

  const sources = await loadPlanInputSources(tx, roots);

  const plans = await tx.plan.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    where: {
      OR: [
        { sourceSkillIds: { hasSome: sources.skillIds } },
        { items: { some: { skillId: { in: sources.skillIds } } } },
        { goal: { examBlueprintId: { in: [...blueprintIds] } } },
        { goal: { primaryCourseId: { in: [...courseIds] } } },
        { items: { some: { lessonId: { in: sources.lessonIds } } } },
      ],
    },
  });

  return plans.map(({ id }) => id);
}
