import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { sortByCost } from "./_utils/sort-by-cost";

const USER_SPEND_DAYS = 30;

/**
 * Read inside the user page's `"use cache: private"` section, which can't call `connection()`, so
 * the clock is read here.
 */
export const getUserAiSpend = cacheAdminData(async (userId: string) => {
  const since = new Date(Date.now() - USER_SPEND_DAYS * MS_PER_DAY);

  const rows = await prisma.orm.public.AiCall.where({ userId })
    .where((call) => call.createdAt.gte(since))
    .groupBy("task")
    .aggregate((aggregate) => ({ calls: aggregate.count(), costUsd: aggregate.sum("costUsd") }));

  return {
    days: USER_SPEND_DAYS,
    tasks: sortByCost(rows).map((row) => ({ ...row, costUsd: row.costUsd ?? 0 })),
  };
});
