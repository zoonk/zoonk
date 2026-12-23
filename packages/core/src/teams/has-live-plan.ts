import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

const TEAMS_PLAN = "teams";

/**
 * Whether a company pays for its people now: by card, or by a contract our team hasn't ended. A contract's last
 * day closes nothing by itself.
 */
export async function hasLivePlan(
  organizationId: string,
  {
    db = prisma,
    now = new Date(),
  }: { db?: Pick<TransactionClient, "subscription">; now?: Date } = {},
): Promise<boolean> {
  const plan = await db.subscription.findFirst({
    select: { id: true },
    where: {
      OR: [
        { provider: "stripe", status: { in: ["active", "trialing"] } },
        { periodStart: { lte: now }, provider: "zoonk" },
      ],
      endedAt: null,
      plan: TEAMS_PLAN,
      referenceId: organizationId,
    },
  });

  return plan !== null;
}
