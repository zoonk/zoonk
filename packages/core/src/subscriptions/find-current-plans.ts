import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { type TransactionClient } from "@zoonk/db";

/** The plan each of these people can use now. Whoever is missing is on the free one. */
export async function findCurrentPlans(
  db: TransactionClient,
  userIds: readonly string[],
): Promise<Map<string, string>> {
  const subscriptions = await db.query.subscriptions.findMany({
    columns: { plan: true, referenceId: true },
    // The newest row is written last, so it's the one kept, as `getActiveSubscriptionQuery` picks.
    orderBy: { id: "asc" },
    where: { ...getActiveSubscriptionFilter(new Date()), referenceId: { in: [...userIds] } },
  });

  return new Map(subscriptions.map(({ plan, referenceId }) => [referenceId, plan]));
}
