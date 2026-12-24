import { type TransactionClient } from "../../index";
import { type SeedUsers } from "./users";

export async function seedSubscriptions(
  prisma: TransactionClient,
  users: SeedUsers,
): Promise<void> {
  const allUsers = Object.values(users);
  const userIds = allUsers.map((user) => user.id);

  await prisma.orm.public.Subscription.where((row) => row.referenceId.in(userIds)).deleteAndCount();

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

  await prisma.orm.public.Subscription.createAndCount(subscriptionData);
}
