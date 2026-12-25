import { type SQL, sql } from "@zoonk/db";

/** Saved from the goal, or anywhere if its plan holds the lesson; with a company, only from a goal there. */
export function savedLessonsForGoal({ goalId, userId }: { goalId: SQL; userId: SQL }): SQL {
  return sql`
    SELECT saved.id, saved.lesson_id, saved.title, saved.created_at
    FROM saved_lessons saved
    WHERE saved.user_id = ${userId}
      AND (
        saved.goal_id = ${goalId}
        OR EXISTS (
          SELECT 1 FROM plan_items item
          JOIN plans plan ON plan.id = item.plan_id
          JOIN goals holder ON holder.id = plan.goal_id
          WHERE plan.goal_id = ${goalId} AND item.lesson_id = saved.lesson_id
            AND (
              holder.organization_id IS NULL
              OR EXISTS (
                SELECT 1 FROM goals origin
                WHERE origin.id = saved.goal_id AND origin.organization_id = holder.organization_id
              )
            )
        )
      )`;
}
