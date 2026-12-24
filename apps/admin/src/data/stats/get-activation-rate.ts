import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import "server-only";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { and, countRows, prisma } from "@zoonk/db";

export async function getActivationRate(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const signups = prisma.orm.public.User.where(registeredAnalyticsUserWhere).where((user) =>
    and(user.createdAt.gte(range.start), user.createdAt.lte(range.end)),
  );

  const [activated, total] = await Promise.all([
    countRows(
      signups.where((user) =>
        user.learningEvents.some((event, tools) =>
          and(event.endedAt.isNotNull(), lessonRunWhere(event, tools)),
        ),
      ),
    ),
    countRows(signups),
  ]);

  const rate = total === 0 ? null : (activated / total) * 100;

  return { activated, rate, total };
}
