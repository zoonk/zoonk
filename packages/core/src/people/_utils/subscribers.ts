import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { db } from "@zoonk/db";
import { io } from "next/cache";

/** Which of these people subscribe, from their own payments: a company's plan covers no one's page. */
export async function findSubscribers(userIds: readonly string[]): Promise<ReadonlySet<string>> {
  if (userIds.length === 0) {
    return new Set();
  }

  await io();

  const subscriptions = await db.query.subscriptions.findMany({
    columns: { referenceId: true },
    where: { ...getActiveSubscriptionFilter(new Date()), referenceId: { in: [...userIds] } },
  });

  return new Set(subscriptions.map(({ referenceId }) => referenceId));
}
