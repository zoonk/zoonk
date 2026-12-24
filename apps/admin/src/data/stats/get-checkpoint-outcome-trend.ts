import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { PASS_SHARE } from "@zoonk/core/checkpoints/checkpoint-rules";
import { queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

type CheckpointOutcomeKind = "checkpoint" | "mock";

export type CheckpointOutcomeRow = {
  answers: number;
  correct: number;
  date: Date;
  finished: number;
  passed: number;
};

/** The pass mark is core's `getPassMark` rule, `CEIL(questions * PASS_SHARE)`, in SQL. */
export const getCheckpointOutcomeTrend = cacheAdminData(
  async (
    kind: CheckpointOutcomeKind,
    start: Date,
    end: Date,
    period: HistoryPeriod,
    timeZone: string,
  ) => {
    const range = getZonedRange({ end, start, timeZone });

    const dateBucketSql = getStatsTimestampBucketSql({
      column: sql`learning_events.ended_at`,
      period,
      timeZone,
    });

    return queryRows(
      sql`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(*)::int AS finished,
        SUM(learning_events.correct_answers)::int AS correct,
        SUM(learning_events.correct_answers + learning_events.incorrect_answers)::int AS answers,
        COUNT(*) FILTER (
          WHERE learning_events.correct_answers >= CEIL(
            (learning_events.correct_answers + learning_events.incorrect_answers)
            * ${PASS_SHARE}::float
          )
        )::int AS passed
      FROM learning_events
      JOIN users ON users.id = learning_events.user_id
      WHERE
        ${registeredAnalyticsUserSql}
        AND learning_events.kind = ${kind}::"LearningEventKind"
        AND learning_events.ended_at >= ${range.start}
        AND learning_events.ended_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
      {
        answers: "pg/int4@1",
        correct: "pg/int4@1",
        date: "zoonk/day@1",
        finished: "pg/int4@1",
        passed: "pg/int4@1",
      },
    );
  },
);
