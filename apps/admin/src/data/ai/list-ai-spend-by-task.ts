import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, sql } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

type TaskSpendRow = {
  calls: bigint;
  cost_usd: number | null;
  p50_latency_ms: number | null;
  task: string;
};

export async function listAiSpendByTask(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const { rows } = await db.execute<TaskSpendRow>(sql`
    SELECT
      task,
      COUNT(*) AS calls,
      SUM(cost_usd) AS cost_usd,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) AS p50_latency_ms
    FROM ai_calls
    WHERE created_at >= ${since}
    GROUP BY task
    ORDER BY SUM(cost_usd) DESC NULLS LAST
  `);

  return rows.map((row) => ({
    calls: Number(row.calls),
    costUsd: row.cost_usd ?? 0,
    p50LatencyMs: row.p50_latency_ms,
    task: row.task,
  }));
}
