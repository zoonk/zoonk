import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, queryRows, related, sql } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

const TOP_SPENDERS = 20;

const SPENDER_COLUMNS = {
  calls: "pg/int8@1",
  cost_usd: { codecId: "pg/float8@1", nullable: true },
  id: "pg/text@1",
} as const;

type SpenderRow = { calls: bigint; cost_usd: number | null; id: string };

function toSpend(row: SpenderRow) {
  return { calls: Number(row.calls), costUsd: row.cost_usd ?? 0, id: row.id };
}

export async function listTopAiSpendingGoals(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const rows = await queryRows(
    sql`
    SELECT goal_id AS id, COUNT(*) AS calls, SUM(cost_usd) AS cost_usd
    FROM ai_calls
    WHERE created_at >= ${since} AND goal_id IS NOT NULL
    GROUP BY goal_id
    ORDER BY SUM(cost_usd) DESC NULLS LAST
    LIMIT ${TOP_SPENDERS}
  `,
    SPENDER_COLUMNS,
  );

  const goals = await prisma.orm.public.Goal.where((goal) => goal.id.in(rows.map((row) => row.id)))
    .select("id", "kind", "title")
    .include("user", (user) => user.select("email", "id"))
    .all();

  const goalsById = new Map(goals.map((goal) => [goal.id, { ...goal, user: related(goal.user) }]));

  return rows.map((row) => ({ ...toSpend(row), goal: goalsById.get(row.id) ?? null }));
}

export async function listTopAiSpendingLearners(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const rows = await queryRows(
    sql`
    SELECT user_id AS id, COUNT(*) AS calls, SUM(cost_usd) AS cost_usd
    FROM ai_calls
    WHERE created_at >= ${since} AND user_id IS NOT NULL
    GROUP BY user_id
    ORDER BY SUM(cost_usd) DESC NULLS LAST
    LIMIT ${TOP_SPENDERS}
  `,
    SPENDER_COLUMNS,
  );

  const users = await prisma.orm.public.User.where((user) => user.id.in(rows.map((row) => row.id)))
    .select("email", "id", "isAnonymous", "name")
    .all();

  const usersById = new Map(users.map((user) => [user.id, user]));

  return rows.map((row) => ({ ...toSpend(row), user: usersById.get(row.id) ?? null }));
}
