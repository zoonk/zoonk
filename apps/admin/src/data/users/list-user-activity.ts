import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { queryRows, sql } from "@zoonk/db";

export const listUserActivity = cacheAdminData((userId: string, since: Date) =>
  queryRows(
    sql`
    SELECT activity_date AS date, lessons_completed AS "lessonsCompleted", time_spent_seconds AS "timeSpentSeconds"
    FROM (${getLearnerActivityDaysSql()}) days
    WHERE days.user_id = ${userId}::uuid AND days.activity_date >= ${since}::date
    ORDER BY activity_date
  `,
    { date: "zoonk/day@1", lessonsCompleted: "pg/int4@1", timeSpentSeconds: "pg/int4@1" },
  ),
);
