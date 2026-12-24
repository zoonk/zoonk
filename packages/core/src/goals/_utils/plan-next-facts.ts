import "server-only";
import { CourseLevel, queryRows, sql } from "@zoonk/db";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";

export type PlanNextFacts = {
  goalId: string;
  /**
   * The level of the plan's next lesson in the primary course: a chapter placed there, or a stand-in
   * whose skill the graph doesn't map to another course (its skill's level).
   */
  nextLevel: CourseLevel | null;
  /** The primary course's chapter that holds that lesson; null for a stand-in not written yet. */
  nextChapterId: string | null;
  planId: string;
  stage: number | null;
};

const LEARN = [...LEARN_KINDS];

export async function loadPlanNextFacts(
  scope: { planIds: readonly string[] } | { userId: string },
): Promise<PlanNextFacts[]> {
  const where =
    "planIds" in scope
      ? sql`p.id = ANY(${[...scope.planIds]}::uuid[])`
      : sql`g.user_id = ${scope.userId}::uuid AND g.status <> 'archived'`;

  const rows = await queryRows(
    sql`
    SELECT
      p.id AS "planId",
      p.goal_id AS "goalId",
      (
        SELECT NULLIF(count(DISTINCT i.stage), 0)::int FROM plan_items i
        JOIN LATERAL (
          SELECT first.position, first.stage FROM plan_items first
          WHERE first.plan_id = p.id AND first.status = 'todo'
          ORDER BY first.position ASC
          LIMIT 1
        ) next ON i.position <= next.position OR i.stage = next.stage
        WHERE i.plan_id = p.id AND i.status <> 'skipped' AND i.kind::text = ANY(${LEARN}::text[])
      ) AS stage,
      next.level AS "nextLevel",
      next.chapter_id AS "nextChapterId"
    FROM plans p
    JOIN goals g ON g.id = p.goal_id
    LEFT JOIN LATERAL (
        SELECT COALESCE(cc.level::text, s.level::text) AS level, cc.chapter_id FROM plan_items i
        LEFT JOIN course_chapters cc
          ON cc.chapter_id = i.chapter_id AND cc.course_id = g.primary_course_id
        LEFT JOIN skills s ON s.id = i.skill_id
        WHERE i.plan_id = p.id AND i.status = 'todo' AND i.kind::text = ANY(${LEARN}::text[])
          AND (
            cc.course_id IS NOT NULL
            OR (
              i.chapter_id IS NULL
              AND i.skill_id::text NOT IN (
                SELECT sk ->> 'skillId'
                FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(p.graph -> 'skills') = 'array'
                    THEN p.graph -> 'skills' ELSE '[]'::jsonb END
                ) AS sk
                WHERE sk ->> 'skillId' IS NOT NULL
                  AND sk -> 'courseIds' ->> 0 <> g.primary_course_id::text
              )
            )
          )
        ORDER BY i.position ASC
        LIMIT 1
    ) next ON true
    WHERE ${where}`,
    {
      goalId: "pg/text@1",
      nextChapterId: { codecId: "pg/text@1", nullable: true },
      nextLevel: { codecId: "pg/text@1", nullable: true },
      planId: "pg/text@1",
      stage: { codecId: "pg/int4@1", nullable: true },
    },
  );

  return rows.map((row) => ({
    ...row,
    nextLevel: Object.values(CourseLevel).find((level) => level === row.nextLevel) ?? null,
  }));
}
