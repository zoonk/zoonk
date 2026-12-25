import "server-only";
import { type TransactionClient, asc, eq, foundRow, tables } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";
import { recordFollowUps } from "../../follow-ups/owe-follow-ups";
import { isActive } from "../_utils/brand-actor";
import { withTeamLocked } from "./lock-team";

/**
 * Another owner who can act, or the admin who joined first, who owns the page from now and is owed
 * the news. Null when nobody else can run it. Call it under the team's lock.
 */
export async function passOnPage(
  tx: TransactionClient,
  { leaverId, organizationId }: { leaverId?: string; organizationId: string },
): Promise<{ isNew: boolean; userId: string } | null> {
  const people = await tx.query.members.findMany({
    columns: { id: true, role: true, userId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      organizationId,
      role: { in: ["admin", "owner"] },
      ...(leaverId && { userId: { ne: leaverId } }),
    },
    with: { user: { columns: { banned: true, isAnonymous: true } } },
  });

  const active = people.filter(({ user }) => isActive(user));
  const next = active.find(({ role }) => role === "owner") ?? active[0];

  if (!next || next.role === "owner") {
    return next ? { isNew: false, userId: next.userId } : null;
  }

  foundRow(
    await tx
      .update(tables.members)
      .set({ role: "owner" })
      .where(eq(tables.members.id, next.id))
      .returning({ id: tables.members.id }),
  );

  await recordFollowUps({
    db: tx,
    followUps: [{ input: { organizationId }, kind: "tellNewOwner" }],
    userId: next.userId,
  });

  return { isNew: true, userId: next.userId };
}

/** For a page found with no owner, such as when passing it on failed as the last one left. False when nobody can own it. */
export async function keepOwned(organizationId: string): Promise<boolean> {
  const next = await withTeamLocked(organizationId, async (tx) =>
    passOnPage(tx, { organizationId }),
  );

  if (next?.isNew) {
    await startFollowUps(next.userId);
  }

  return next !== null;
}
