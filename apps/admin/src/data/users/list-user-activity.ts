import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { prisma } from "@zoonk/db";

type ActivityDay = { date: Date; lessonsCompleted: number; timeSpentSeconds: number };

export const listUserActivity = cacheAdminData(
  (userId: string, since: Date) =>
    prisma.$queryRaw<ActivityDay[]>`
    SELECT activity_date AS date, lessons_completed AS "lessonsCompleted", time_spent_seconds AS "timeSpentSeconds"
    FROM (${getLearnerActivityDaysSql()}) days
    WHERE days.user_id = ${userId}::uuid AND days.activity_date >= ${since}::date
    ORDER BY activity_date
  `,
);
