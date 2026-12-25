import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";
import { resolvePlanInputDependents } from "./plan-input-dependencies";

/**
 * A plan writes new lessons for a skill its course teaches in none. Once a company takes the last
 * one out of its course, the skill counts as outlined there, so the plan drops it instead of paying
 * for a replacement. Call it in the transaction that locked these plans, after the lessons left.
 */
export async function stopReplacingLessons(
  tx: TransactionClient,
  { courseIds, skillIds }: { courseIds: readonly string[]; skillIds: readonly string[] },
): Promise<void> {
  if (courseIds.length === 0 || skillIds.length === 0) {
    return;
  }

  const planIds = await resolvePlanInputDependents(tx, { skillIds });

  await tx.execute(sql`
    WITH company_courses AS (
      SELECT id FROM courses
      WHERE id = ANY(${sql.param([...courseIds])}::uuid[]) AND organization_id IS NOT NULL
    ), untaught AS (
      SELECT unnest(${sql.param([...skillIds])}::uuid[]) AS id
      EXCEPT
      SELECT taught.skill_id FROM lesson_skills AS taught
      JOIN chapter_lessons AS lesson ON lesson.lesson_id = taught.lesson_id
      JOIN course_chapters AS chapter ON chapter.chapter_id = lesson.chapter_id
      WHERE chapter.course_id IN (SELECT id FROM company_courses)
    ), entries AS (
      SELECT plan.id, entry.position, entry.skill,
        entry.skill->>'skillId' IN (SELECT id::text FROM untaught) AND (
          COALESCE(entry.skill->'courseIds', '[]') ?| ARRAY(SELECT id::text FROM company_courses)
          OR (
            COALESCE(entry.skill->'courseIds', '[]') = '[]'
            AND goal.primary_course_id IN (SELECT id FROM company_courses)
          )
        ) AS settled
      FROM plans AS plan
      JOIN goals AS goal ON goal.id = plan.goal_id
      CROSS JOIN LATERAL jsonb_array_elements(plan.graph->'skills')
        WITH ORDINALITY AS entry(skill, position)
      WHERE plan.id = ANY(${sql.param(planIds)}::uuid[])
    ), graphs AS (
      SELECT id, jsonb_agg(
        CASE WHEN settled THEN skill || '{"outlined": true}' ELSE skill END ORDER BY position
      ) AS skills
      FROM entries GROUP BY id HAVING bool_or(settled)
    )
    UPDATE plans
    SET graph = jsonb_set(plans.graph, '{skills}', graphs.skills), input_version = input_version + 1
    FROM graphs WHERE plans.id = graphs.id
  `);
}
