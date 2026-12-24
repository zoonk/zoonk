import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getStripePrices } from "@zoonk/auth/stripe/prices";
import { prisma, queryRows, sql } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { PLUS_PLAN } from "@zoonk/utils/subscription";
import { getAiSpendMonthStart } from "./_utils/ai-spend-since";

const CENTS_PER_DOLLAR = 100;
const MONTHS_PER_YEAR = 12;

const GOALS_PER_LEARNER = 3;

export type PlusBilling = "granted" | "monthly" | "trial" | "yearly";

type PlusLearnerRow = { billing_interval: string | null; provider: string; status: string };

function toBilling(row: PlusLearnerRow): PlusBilling {
  if (row.status === "trialing") {
    return "trial";
  }

  if (row.provider === "zoonk") {
    return "granted";
  }

  return row.billing_interval === "year" ? "yearly" : "monthly";
}

async function loadMonthlyPrices(): Promise<Record<PlusBilling, number> | null> {
  const { data } = await safeAsync(() =>
    getStripePrices([PLUS_PLAN.lookupKey, PLUS_PLAN.annualLookupKey], "usd"),
  );

  const monthly = data?.get(PLUS_PLAN.lookupKey);
  const yearly = data?.get(PLUS_PLAN.annualLookupKey);

  if (!monthly || !yearly) {
    return null;
  }

  return {
    granted: 0,
    monthly: monthly.amount / CENTS_PER_DOLLAR,
    trial: 0,
    yearly: yearly.amount / CENTS_PER_DOLLAR / MONTHS_PER_YEAR,
  };
}

export async function listPlusLearnerCosts(timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendMonthStart(timeZone);

  const [rows, prices] = await Promise.all([
    queryRows(
      sql`
      WITH plus AS (
        SELECT DISTINCT ON (reference_id)
          reference_id AS id, billing_interval, provider, status
        FROM subscriptions
        WHERE plan != 'free'
          AND status IN ('active', 'trialing')
          AND (provider != 'apple' OR (ended_at IS NULL AND period_end > NOW()))
        ORDER BY reference_id, id DESC
      )
      SELECT plus.id, plus.billing_interval, plus.provider, plus.status,
        COUNT(ai_calls.id) AS calls, SUM(ai_calls.cost_usd) AS cost_usd
      FROM plus
      LEFT JOIN ai_calls ON ai_calls.user_id = plus.id AND ai_calls.created_at >= ${since}
      GROUP BY plus.id, plus.billing_interval, plus.provider, plus.status
      ORDER BY SUM(ai_calls.cost_usd) DESC NULLS LAST, plus.id
    `,
      {
        billing_interval: { codecId: "pg/text@1", nullable: true },
        calls: "pg/int8@1",
        cost_usd: { codecId: "pg/float8@1", nullable: true },
        id: "pg/text@1",
        provider: "pg/text@1",
        status: "pg/text@1",
      },
    ),
    loadMonthlyPrices(),
  ]);

  const userIds = rows.map((row) => row.id);

  const [users, goalCosts] = await Promise.all([
    prisma.orm.public.User.where((user) => user.id.in(userIds))
      .select("email", "id", "name")
      .all(),
    queryRows(
      sql`
      SELECT user_id, goal_id, SUM(cost_usd) AS cost_usd
      FROM ai_calls
      WHERE created_at >= ${since} AND goal_id IS NOT NULL AND user_id = ANY(${userIds}::uuid[])
      GROUP BY user_id, goal_id
      ORDER BY SUM(cost_usd) DESC NULLS LAST
    `,
      {
        cost_usd: { codecId: "pg/float8@1", nullable: true },
        goal_id: "pg/text@1",
        user_id: "pg/text@1",
      },
    ),
  ]);

  const goals = await prisma.orm.public.Goal.where((goal) =>
    goal.id.in(goalCosts.map((row) => row.goal_id)),
  )
    .select("id", "kind", "title")
    .all();

  const usersById = new Map(users.map((user) => [user.id, user]));
  const goalsById = new Map(goals.map((goal) => [goal.id, goal]));

  const goalsOf = (userId: string) =>
    goalCosts
      .filter((row) => row.user_id === userId)
      .slice(0, GOALS_PER_LEARNER)
      .flatMap((row) => {
        const goal = goalsById.get(row.goal_id);
        return goal ? [{ ...goal, costUsd: row.cost_usd ?? 0 }] : [];
      });

  const learners = rows.map((row) => {
    const billing = toBilling(row);

    return {
      billing,
      calls: Number(row.calls),
      costUsd: row.cost_usd ?? 0,
      goals: goalsOf(row.id),
      id: row.id,
      paysUsd: prices ? prices[billing] : null,
      user: usersById.get(row.id) ?? null,
    };
  });

  return { learners, prices, since };
}
