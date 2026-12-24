import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { lessonRunSql, timedLessonSql } from "@/data/stats/_utils/lesson-run";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";

/** The ledger keeps lesson-kind snapshots after their lessons are deleted. */
export const getAvgTimeByLessonKind = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const results = await queryRows(
      sql`
    SELECT
      COALESCE(learning_events.lesson_kind, 'unknown') AS kind,
      (AVG(learning_events.seconds) FILTER (WHERE ${timedLessonSql}))::float AS avg_duration,
      COUNT(*) FILTER (WHERE learning_events.ended_at IS NOT NULL) AS completed,
      COUNT(*) AS started
    FROM learning_events
    JOIN users ON users.id = learning_events.user_id
    WHERE
      ${registeredAnalyticsUserSql}
      AND ${lessonRunSql}
      AND learning_events.started_at >= ${range.start}
      AND learning_events.started_at <= ${range.end}
    GROUP BY 1
    ORDER BY avg_duration DESC NULLS LAST
  `,
      {
        avg_duration: { codecId: "pg/float8@1", nullable: true },
        completed: "pg/int8@1",
        kind: "pg/text@1",
        started: "pg/int8@1",
      },
    );

    return results.map((row) => ({
      avgDuration: row.avg_duration === null ? null : Math.round(row.avg_duration),
      completionCount: Number(row.completed),
      completionRate: (Number(row.completed) / Number(row.started)) * 100,
      kind: row.kind,
      startedCount: Number(row.started),
    }));
  },
);
