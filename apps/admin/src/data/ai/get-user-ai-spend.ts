import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const USER_SPEND_DAYS = 30;

export async function getUserAiSpend(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const now = await getRequestInstant();
  const since = new Date(now.getTime() - USER_SPEND_DAYS * MS_PER_DAY);

  const rows = await prisma.aiCall.groupBy({
    _count: { id: true },
    _sum: { costUsd: true },
    by: ["task"],
    orderBy: { _sum: { costUsd: "desc" } },
    where: { createdAt: { gte: since }, userId },
  });

  return {
    days: USER_SPEND_DAYS,
    tasks: rows.map((row) => ({
      calls: row._count.id,
      costUsd: row._sum.costUsd ?? 0,
      task: row.task,
    })),
  };
}
