import "server-only";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, sql } from "@zoonk/db";

type ActivityDay = { date: Date; lessonsCompleted: number; timeSpentSeconds: number };

export async function listUserActivity(userId: string, since: Date) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db
    .execute<ActivityDay>(sql`
    SELECT activity_date AS date, lessons_completed AS "lessonsCompleted", time_spent_seconds AS "timeSpentSeconds"
    FROM (${getLearnerActivityDaysSql()}) days
    WHERE days.user_id = ${userId}::uuid AND days.activity_date >= ${since}::date
    ORDER BY activity_date
  `)
    .then(({ rows }) => rows);
}
