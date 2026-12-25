import "server-only";
import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { db, matching, tables } from "@zoonk/db";

export async function getNewSignups(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  return db.$count(
    tables.users,
    matching.users({
      ...registeredAnalyticsUserWhere,
      createdAt: { gte: range.start, lte: range.end },
    }),
  );
}
