import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { queryRows, sql } from "@zoonk/db";

export const countSubscribersByPlan = cacheAdminData(async () => {
  const results = await queryRows(
    sql`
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
      WHERE ${registeredAnalyticsUserSql} AND subscriptions.status = 'active'
    )
    SELECT plan, COUNT(*) AS count
    FROM current_subscriptions
    WHERE subscription_rank = 1
    GROUP BY plan
    ORDER BY plan ASC
  `,
    { count: "pg/int8@1", plan: "pg/text@1" },
  );

  return results.map((row) => ({ count: Number(row.count), plan: row.plan }));
});
