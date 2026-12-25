import "server-only";
import { type TransactionClient, asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { after } from "next/server";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { isActive } from "../_utils/brand-actor";
import { endLostPlan } from "../billing/handle-company-event";
import { lockTeam } from "./lock-team";

/** Another owner first, then the admin who joined first. */
async function findWhoRunsIt(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
) {
  const people = await tx.query.members.findMany({
    columns: { id: true, role: true, userId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { organizationId, role: { in: ["admin", "owner"] }, userId: { ne: userId } },
    with: { user: { columns: { banned: true, isAnonymous: true } } },
  });

  const active = people.filter(({ user }) => isActive(user));
  return active.find(({ role }) => role === "owner") ?? active[0] ?? null;
}

async function leaveBrand(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  await lockTeam(tx, organizationId);

  const leaver = await tx.query.members.findFirst({
    columns: { role: true },
    where: { organizationId, userId },
  });

  const next = await findWhoRunsIt(tx, { organizationId, userId });

  // They stay until the account goes, so a deletion that fails after this leaves them their page.
  if (!next) {
    after(() => endLostPlan(organizationId));
    return;
  }

  // Now, so a teammate deleting theirs at the same moment never hands the page to this one.
  await tx.delete(tables.members).where(matching.members({ organizationId, userId }));

  if (leaver?.role !== "owner" || next.role === "owner") {
    return;
  }

  foundRow(
    await tx
      .update(tables.members)
      .set({ role: "owner" })
      .where(eq(tables.members.id, next.id))
      .returning({ id: tables.members.id }),
  );

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { organizationId }, kind: "tellNewOwner" }],
    userId: next.userId,
  });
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
