import "server-only";
import { type TransactionClient, db, desc, foundRow } from "@zoonk/db";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";

/** Each card that ever paid for a plan, or started a trial with one. Stripe's own copy is read by who changes it. */
export function readCards({
  db: client = db,
  organizationIds,
}: {
  db?: TransactionClient;
  organizationIds: readonly string[];
}) {
  return client.query.subscriptions.findMany({
    columns: {
      cancelAt: true,
      endedAt: true,
      id: true,
      periodEnd: true,
      periodStart: true,
      plan: true,
      referenceId: true,
      seats: true,
      startedAt: true,
      status: true,
    },
    orderBy: (row) => [desc(row.startedAt), desc(row.id)],
    where: {
      plan: { in: [...CONTRACT_PLANS.schools] },
      provider: "stripe",
      referenceId: { in: [...organizationIds] },
      startedAt: { isNotNull: true },
    },
  });
}

export type StoredCard = Awaited<ReturnType<typeof readCards>>[number];

/** Who has a plan, for what's known only by its id. */
export async function findPlanHolder(subscriptionId: string): Promise<string> {
  const { referenceId } = foundRow(
    await db.query.subscriptions.findFirst({
      columns: { referenceId: true },
      where: { id: subscriptionId },
    }),
  );

  return referenceId;
}
