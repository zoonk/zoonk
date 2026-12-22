import "server-only";
import { type SubscriptionWhereInput, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { io } from "next/cache";

/** A failed renewal keeps its access for a week from the start of the unpaid period. */
function paidWhere(now: Date): SubscriptionWhereInput {
  return {
    OR: [
      { status: { in: ["active", "trialing"] } },
      { periodStart: { gt: new Date(now.getTime() - MS_PER_WEEK), lte: now }, status: "past_due" },
    ],
    endedAt: null,
    provider: "stripe",
  };
}

/** Which of these companies pay now, for a list that shows many. */
export async function listSubscribed(organizationIds: string[]): Promise<Set<string>> {
  await io();

  const rows = await prisma.subscription.findMany({
    select: { referenceId: true },
    where: { ...paidWhere(new Date()), referenceId: { in: organizationIds } },
  });

  return new Set(rows.map((row) => row.referenceId));
}

export function findBrandSubscription({
  organizationId,
  now = new Date(),
  db = prisma,
}: {
  organizationId: string;
  now?: Date;
  db?: TransactionClient;
}) {
  return db.subscription.findFirst({
    orderBy: { id: "desc" },
    select: { id: true, periodEnd: true, periodStart: true, status: true },
    where: { ...paidWhere(now), referenceId: organizationId },
  });
}
