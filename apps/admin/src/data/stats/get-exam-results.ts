import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";

export async function getExamResults(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  return queryRows(
    sql`
    SELECT
      exam_results.exam_name AS "examName",
      COUNT(*)::int AS reports,
      COUNT(*) FILTER (WHERE exam_results.passed)::int AS passed,
      COUNT(*) FILTER (
        WHERE exam_results.score IS NOT NULL AND exam_results.estimate_low IS NOT NULL
      )::int AS "withEstimate",
      COUNT(*) FILTER (
        WHERE exam_results.score BETWEEN exam_results.estimate_low AND exam_results.estimate_high
      )::int AS "withinEstimate",
      AVG(
        exam_results.score - (exam_results.estimate_low + exam_results.estimate_high) / 2
      )::float AS "avgEstimateError",
      AVG(exam_results.mocks_taken)::float AS "avgMocks"
    FROM exam_results
    JOIN users ON users.id = exam_results.user_id
    WHERE
      ${registeredAnalyticsUserSql}
      AND exam_results.reported_at >= ${range.start}
      AND exam_results.reported_at <= ${range.end}
    GROUP BY exam_results.exam_name
    ORDER BY reports DESC
  `,
    {
      /** Official score minus the middle of the estimate, on reports with both on the same scale. */
      avgEstimateError: { codecId: "pg/float8@1", nullable: true },
      avgMocks: "pg/float8@1",
      examName: "pg/text@1",
      passed: "pg/int4@1",
      reports: "pg/int4@1",
      withEstimate: "pg/int4@1",
      withinEstimate: "pg/int4@1",
    },
  );
}
