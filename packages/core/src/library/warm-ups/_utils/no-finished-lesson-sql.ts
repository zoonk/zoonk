import "server-only";
import { sql } from "@zoonk/db";

/**
 * A learner well into a goal doesn't get its beginner cards again. Finished lesson runs count
 * without their lessons, so one whose lesson was deleted still does. Reads goal `g`.
 */
export const NO_FINISHED_LESSON = sql`
  NOT EXISTS (
    SELECT 1 FROM learning_events run
    WHERE run.user_id = g.user_id
      AND run.kind IN ('lesson', 'review')
      AND run.lesson_kind = 'library'
      AND run.ended_at IS NOT NULL
      AND (
        run.goal_id = g.id
        OR EXISTS (
          SELECT 1 FROM plan_items item JOIN plans plan ON plan.id = item.plan_id
          WHERE plan.goal_id = g.id
            AND item.lesson_id = (run.content_ids->>'lessonId')::uuid
        )
      )
  )`;
