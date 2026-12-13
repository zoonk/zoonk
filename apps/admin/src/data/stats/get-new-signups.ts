import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export const getNewSignups = cacheAdminData(async (start: Date, end: Date, timeZone: string) => {
  const range = getZonedRange({ end, start, timeZone });

  return prisma.user.count({
    where: { ...trackedAnalyticsUserWhere, createdAt: { gte: range.start, lte: range.end } },
  });
});
