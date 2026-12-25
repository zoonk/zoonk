import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { after } from "next/server";
import { startFollowUps } from "../../follow-ups/follow-up-starter";
import { endLostPlan } from "../billing/handle-company-event";
import { passOnPage } from "./keep-owned";
import { lockTeam } from "./lock-team";

async function leaveBrand(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  await lockTeam(tx, organizationId);

  const membership = { organizationId, userId };

  const leaver = await tx.query.members.findFirst({ columns: { role: true }, where: membership });

  const next =
    leaver?.role === "owner" ? await passOnPage(tx, { leaverId: userId, organizationId }) : null;

  // They stay until the account goes, so a deletion that fails after this leaves them their page.
  if (leaver?.role === "owner" && !next) {
    after(() => endLostPlan(organizationId));
    return;
  }

  // Now, so a teammate deleting theirs at the same moment never leaves the page to this one.
  await tx.delete(tables.members).where(matching.members(membership));

  if (next?.isNew) {
    after(() => startFollowUps(next.userId));
  }
}

/**
 * Whoever deletes their account can't be charged for a page nobody can stop. An admin owns it from
 * now, and with nobody else to run it, its plan ends (`syncCompanySubscription`).
 */
export async function leaveBrands(tx: TransactionClient, userId: string): Promise<void> {
  const teams = await tx.query.members.findMany({
    columns: { organizationId: true },
    orderBy: { organizationId: "asc" },
    where: {
      organization: { brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } } },
      role: { in: ["admin", "owner"] },
      userId,
    },
  });

  for (const { organizationId } of teams) {
    // oxlint-disable-next-line no-await-in-loop -- Each company is locked in turn, in one order.
    await leaveBrand(tx, { organizationId, userId });
  }
}
