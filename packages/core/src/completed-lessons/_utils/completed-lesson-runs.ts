import { type SQL, sql } from "@zoonk/db";
import { SECOND_TAKE_IDENTITY_PATTERN } from "../../library/second-takes/second-take-identity";

/**
 * The learner's finished Library lesson runs. When scoped to a goal, a run counts
 * when its lesson is in the goal's plan, since finishing a lesson checks it off in every plan, or
 * when it was recorded under the goal. Capsule reviews name a lesson but aren't runs of it.
 */
export function completedLessonRuns({
  goalId,
  organizationId,
  userId,
}: {
  goalId: SQL | null;
  organizationId?: string;
  userId: SQL;
}): SQL {
  const scope = goalId
    ? sql`AND (
        run.goal_id = ${goalId}
        OR EXISTS (
          SELECT 1 FROM plan_items item JOIN plans plan ON plan.id = item.plan_id
          WHERE plan.goal_id = ${goalId} AND item.lesson_id = lesson.id
        )
      )`
    : sql``;

  const company = organizationId
    ? sql`AND EXISTS (
    SELECT 1 FROM goals g WHERE g.id = run.goal_id AND g.user_id = run.user_id
    AND g.organization_id = ${organizationId}::uuid
   )`
    : sql``;

  return sql`
    SELECT run.ended_at, run.local_date, lesson.id AS lesson_id, lesson.title,
      lesson.home_chapter_id, lesson.target_language
    FROM learning_events run
    JOIN library_lessons lesson ON lesson.id = (run.content_ids->>'lessonId')::uuid
    WHERE run.user_id = ${userId}
      AND run.kind IN ('lesson', 'review')
      AND run.lesson_kind = 'library'
      AND run.ended_at IS NOT NULL
      AND lesson.identity_key !~ ${SECOND_TAKE_IDENTITY_PATTERN}
      ${company}
      ${scope}`;
}
