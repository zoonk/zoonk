import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";

const APPLE_PROVIDER_ID = "apple";

export function appleAccountFixture({ userId }: { userId: string }) {
  return prisma.account.create({
    data: {
      accountId: `apple-${randomUUID()}`,
      id: randomUUID(),
      providerId: APPLE_PROVIDER_ID,
      userId,
    },
  });
}
