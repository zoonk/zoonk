import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import "server-only";
import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { getZonedRange } from "@/lib/zoned-range";
import { and, countRows, prisma } from "@zoonk/db";

export const getActivationRate = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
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
  },
);
