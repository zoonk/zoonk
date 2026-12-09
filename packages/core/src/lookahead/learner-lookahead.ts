import "server-only";
import { prisma } from "@zoonk/db";
import { findActiveSubscription } from "../auth/subscription";
import { type EntitlementTier } from "../entitlements/contract";

/** Workflow bridge: userId must be the owner of the workflow's authorized goal. */
export async function getLearnerTier(
  userId: string,
  readSubscription: typeof findActiveSubscription = findActiveSubscription,
): Promise<EntitlementTier> {
  const [user, subscription] = await Promise.all([
    prisma.user.findUnique({ select: { isAnonymous: true }, where: { id: userId } }),
    readSubscription(userId),
  ]);

  if (!user || user.isAnonymous) {
    return "guest";
  }

  return subscription ? "plus" : "free";
}
