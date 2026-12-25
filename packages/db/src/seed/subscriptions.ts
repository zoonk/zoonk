import { type TransactionClient, matching, tables } from "../index";
import { getSeedPlus } from "./learners/write-user";
import { type SeedUsers } from "./users";

export async function seedSubscriptions(db: TransactionClient, users: SeedUsers): Promise<void> {
  const userIds = Object.values(users).map((user) => user.id);

  await db
    .delete(tables.subscriptions)
    .where(matching.subscriptions({ referenceId: { in: [...userIds] } }));

  const now = new Date();
  const subscriptionData = userIds.map((userId) => getSeedPlus({ now, userId }));

  if (subscriptionData.length > 0) {
    await db.insert(tables.subscriptions).values(subscriptionData);
  }
}
