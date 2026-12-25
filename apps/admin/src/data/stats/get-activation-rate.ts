import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import "server-only";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { type Filter, db, matching, tables } from "@zoonk/db";

export async function getActivationRate(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const userWhere = {
    ...registeredAnalyticsUserWhere,
    createdAt: { gte: range.start, lte: range.end },
  } satisfies Filter<"users">;

  const [activated, total] = await Promise.all([
    db.$count(
      tables.users,
      matching.users({
        ...userWhere,
        learningEvents: { endedAt: { isNotNull: true }, ...lessonRunWhere },
      }),
    ),
    db.$count(tables.users, matching.users(userWhere)),
  ]);

  const rate = total === 0 ? null : (activated / total) * 100;

  return { activated, rate, total };
}
