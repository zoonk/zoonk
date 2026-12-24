import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { sortByCost } from "./_utils/sort-by-cost";

const USER_SPEND_DAYS = 30;

export async function getUserAiSpend(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const now = await getRequestInstant();
  const since = new Date(now.getTime() - USER_SPEND_DAYS * MS_PER_DAY);

  const rows = await prisma.orm.public.AiCall.where({ userId })
    .where((call) => call.createdAt.gte(since))
    .groupBy("task")
    .aggregate((aggregate) => ({ calls: aggregate.count(), costUsd: aggregate.sum("costUsd") }));

  return {
    days: USER_SPEND_DAYS,
    tasks: sortByCost(rows).map((row) => ({ ...row, costUsd: row.costUsd ?? 0 })),
  };
}
