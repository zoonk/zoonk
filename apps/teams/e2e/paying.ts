import { randomUUID } from "node:crypto";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { prisma } from "../../../packages/db/src/index";

const DAYS_IN = 10;
const DAYS_LEFT = 20;

/** The company's card went through, which only Stripe can say. */
export async function startPaying(company: string): Promise<void> {
  const { id } = await prisma.organization.findFirstOrThrow({
    select: { id: true },
    where: { kind: "teams", name: company },
  });

  await prisma.subscription.create({
    data: {
      periodEnd: new Date(Date.now() + DAYS_LEFT * MS_PER_DAY),
      periodStart: new Date(Date.now() - DAYS_IN * MS_PER_DAY),
      plan: "teams",
      provider: "stripe",
      referenceId: id,
      status: "active",
      stripeSubscriptionId: `sub_${randomUUID()}`,
    },
  });
}
