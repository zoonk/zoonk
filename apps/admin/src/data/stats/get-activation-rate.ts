import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";
import { BRAIN_POWER_PER_LESSON } from "@zoonk/utils/brain-power";

/** Brain Power, not lesson progress rows: a progress reset removes the rows but keeps the credit. */
export const getActivationRate = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const userWhere = {
      ...trackedAnalyticsUserWhere,
      createdAt: { gte: range.start, lte: range.end },
    };

    const [activated, total] = await Promise.all([
      prisma.user.count({
        where: {
          ...userWhere,
          progress: { is: { totalBrainPower: { gte: BigInt(BRAIN_POWER_PER_LESSON) } } },
        },
      }),
      prisma.user.count({ where: userWhere }),
    ]);

    const rate = total === 0 ? 0 : (activated / total) * 100;

    return { activated, rate, total };
  },
);
