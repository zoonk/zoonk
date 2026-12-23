import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const DAYS_LEFT = 20;

/** A plan that's live now, paid by card. */
export async function subscribe(organizationId: string) {
  const now = Date.now();

  return prisma.subscription.create({
    data: {
      periodEnd: new Date(now + DAYS_LEFT * MS_PER_DAY),
      periodStart: new Date(now - MS_PER_DAY),
      plan: "teams",
      provider: "stripe",
      referenceId: organizationId,
      status: "active",
      stripeSubscriptionId: `sub_${randomUUID()}`,
    },
  });
}
