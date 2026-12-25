import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { db, matching, sql } from "@zoonk/db";

export async function countSubscribersByPlan() {
  "use cache: private";
  await requireAdminRouteAccess();

  const { rows: results } = await db.execute<{ count: bigint; plan: string }>(sql`
    WITH current_subscriptions AS (
      SELECT
        subscriptions.plan,
        ROW_NUMBER() OVER (
          PARTITION BY subscriptions.reference_id
          ORDER BY
            COALESCE(subscriptions.period_start, subscriptions.period_end) DESC NULLS LAST,
            subscriptions.id DESC
        ) AS subscription_rank
      FROM subscriptions
      JOIN users ON users.id = subscriptions.reference_id
      WHERE ${registeredAnalyticsUserSql}
        AND subscriptions.status = 'active'
        AND ${matching.subscriptions(getActiveSubscriptionFilter(new Date()))}
    )
    SELECT plan, COUNT(*) AS count
    FROM current_subscriptions
    WHERE subscription_rank = 1
    GROUP BY plan
    ORDER BY plan ASC
  `);

  return results.map((row) => ({ count: Number(row.count), plan: row.plan }));
}
