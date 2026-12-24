import "server-only";
import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { and, countRows, prisma } from "@zoonk/db";

export async function getNewSignups(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  return countRows(
    prisma.orm.public.User.where(registeredAnalyticsUserWhere).where((user) =>
      and(user.createdAt.gte(range.start), user.createdAt.lte(range.end)),
    ),
  );
}
