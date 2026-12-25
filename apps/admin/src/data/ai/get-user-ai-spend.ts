import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { count, db, desc, matching, sum, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const USER_SPEND_DAYS = 30;

export async function getUserAiSpend(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const now = await getRequestInstant();
  const since = new Date(now.getTime() - USER_SPEND_DAYS * MS_PER_DAY);

  const rows = await db
    .select({
      calls: count(),
      costUsd: sum(tables.aiCalls.costUsd).mapWith(Number),
      task: tables.aiCalls.task,
    })
    .from(tables.aiCalls)
    .where(matching.aiCalls({ createdAt: { gte: since }, userId }))
    .groupBy(tables.aiCalls.task)
    .orderBy(desc(sum(tables.aiCalls.costUsd)));

  return {
    days: USER_SPEND_DAYS,
    tasks: rows.map((row) => ({ calls: row.calls, costUsd: row.costUsd ?? 0, task: row.task })),
  };
}
