import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";

/** A failed renewal keeps its access for a week from the start of the unpaid period. */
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
    where: {
      OR: [
        { status: { in: ["active", "trialing"] } },
        {
          periodStart: { gt: new Date(now.getTime() - MS_PER_WEEK), lte: now },
          status: "past_due",
        },
      ],
      endedAt: null,
      provider: "stripe",
      referenceId: organizationId,
    },
  });
}
