import { type PrismaClient } from "../../generated/prisma/client";
import { getSeedPlus } from "./learners/write-user";
import { type SeedUsers } from "./users";

export async function seedSubscriptions(prisma: PrismaClient, users: SeedUsers): Promise<void> {
  const userIds = Object.values(users).map((user) => user.id);

  await prisma.subscription.deleteMany({ where: { referenceId: { in: userIds } } });

  const now = new Date();

  await prisma.subscription.createMany({
    data: userIds.map((userId) => getSeedPlus({ now, userId })),
  });
}
