import { type TransactionClient, matching, tables } from "../index";
import { type SeedUsers } from "./users";

export async function seedSubscriptions(db: TransactionClient, users: SeedUsers): Promise<void> {
  const allUsers = Object.values(users);
  const userIds = allUsers.map((user) => user.id);

  await db
    .delete(tables.subscriptions)
    .where(matching.subscriptions({ referenceId: { in: [...userIds] } }));

  const now = new Date();
  const oneYearFromNow = new Date(now);
  oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);

  const subscriptionData = allUsers.map((user) => ({
    periodEnd: oneYearFromNow,
    periodStart: now,
    plan: "plus",
    provider: "zoonk" as const,
    referenceId: user.id,
    status: "active",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
  }));

  if (subscriptionData.length > 0) {
    await db.insert(tables.subscriptions).values(subscriptionData);
  }
}
