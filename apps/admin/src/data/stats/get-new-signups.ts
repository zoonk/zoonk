import "server-only";
import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export async function getNewSignups(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  return prisma.user.count({
    where: { ...registeredAnalyticsUserWhere, createdAt: { gte: range.start, lte: range.end } },
  });
}
