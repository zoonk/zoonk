import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { after } from "next/server";
import { endLostPlan } from "../billing/handle-company-event";
import { keepOwned } from "./keep-owned";

/**
 * Whoever deletes their account can't be charged for a page nobody can stop. This only reads whose
 * pages they are: what happens to each waits until the account is gone, so a deletion that fails
 * changes nothing, and one that works never waits. The hourly run does what this couldn't.
 */
export async function leaveBrands(tx: TransactionClient, userId: string): Promise<void> {
  const owned = await tx.query.members.findMany({
    columns: { organizationId: true },
    where: {
      organization: { brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } } },
      role: "owner",
      userId,
    },
  });

  if (owned.length === 0) {
    return;
  }

  after(() =>
    Promise.all(
      owned.map(async ({ organizationId }) => {
        if (!(await keepOwned(organizationId))) {
          await endLostPlan(organizationId);
        }
      }),
    ),
  );
}
