import { lessonRunSql } from "@/data/stats/_utils/lesson-run";
import { type SQL, sql } from "@zoonk/db";

type Range = { end: Date; start: Date };

/** daily_progress credits any activity as a lesson. Only the ledger identifies actual lessons. */
export function getLearnerActivityDaysSql(range?: Range): SQL {
  return sql`
    SELECT activity.user_id, activity.activity_date,
      MAX(activity.seconds) AS time_spent_seconds,
      COUNT(*) FILTER (WHERE activity.is_lesson)::int AS lessons_completed
    FROM (
      SELECT user_id, local_date AS activity_date, 0 AS seconds, ${lessonRunSql} AS is_lesson
      FROM learning_events
      WHERE ended_at IS NOT NULL
      ${range ? sql`AND local_date BETWEEN ${range.start}::date AND ${range.end}::date` : sql``}

      UNION ALL

      SELECT user_id, local_date AS activity_date, 0 AS seconds, FALSE AS is_lesson
      FROM attempts
      ${range ? sql`WHERE local_date BETWEEN ${range.start}::date AND ${range.end}::date` : sql``}

      UNION ALL

      SELECT user_id, date AS activity_date, time_spent_seconds AS seconds, FALSE AS is_lesson
      FROM daily_progress
      WHERE (lessons_completed > 0 OR time_spent_seconds > 0 OR correct_answers + incorrect_answers > 0)
      ${range ? sql`AND date BETWEEN ${range.start}::date AND ${range.end}::date` : sql``}
    ) activity
    GROUP BY activity.user_id, activity.activity_date
  `;
}
