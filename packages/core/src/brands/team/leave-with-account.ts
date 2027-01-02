import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { settleOnceGone } from "../../companies/settle-once-gone";
import { endLostPlan } from "../billing/handle-company-event";
import { keepOwned } from "./keep-owned";

async function settlePage(organizationId: string): Promise<void> {
  if (!(await keepOwned(organizationId))) {
    await endLostPlan(organizationId);
  }
}

/**
 * Whoever deletes their account can't be charged for a page nobody can stop. This only reads whose
 * pages they are.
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

  settleOnceGone(new Set(owned.map(({ organizationId }) => organizationId)), settlePage);
}
