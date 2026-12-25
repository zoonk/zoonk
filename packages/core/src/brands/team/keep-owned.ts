import "server-only";
import { type Filter, type TransactionClient, asc, db, eq, foundRow, tables } from "@zoonk/db";
import { withTeamLocked } from "./lock-team";

const NOT_BANNED = [{ banned: { isNull: true } }, { banned: false }] satisfies Filter<"users">[];

/** Someone banned for a while comes back to run it. */
export const ACTIVE_OWNER = {
  role: "owner",
  user: { OR: [...NOT_BANNED, { banExpires: { isNotNull: true } }] },
} satisfies Filter<"members">;

const ACTIVE_ADMIN = { role: "admin", user: { OR: NOT_BANNED } } satisfies Filter<"members">;

async function passOnPage(tx: TransactionClient, organizationId: string): Promise<boolean> {
  const owner = await tx.query.members.findFirst({
    columns: { id: true },
    where: { ...ACTIVE_OWNER, organizationId },
  });

  if (owner) {
    return true;
  }

  const admin = await tx.query.members.findFirst({
    columns: { id: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { ...ACTIVE_ADMIN, organizationId },
  });

  if (!admin) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.members)
      .set({ ownerMailOwedAt: new Date(), role: "owner" })
      .where(eq(tables.members.id, admin.id))
      .returning({ id: tables.members.id }),
  );

  return true;
}

/**
 * A page whose last owner is gone belongs to the admin who joined first, who's owed the news. False
 * when nobody is left to own it, so its plan has to end.
 */
export function keepOwned(organizationId: string): Promise<boolean> {
  return withTeamLocked(organizationId, (tx) => passOnPage(tx, organizationId));
}

/** Internal workflow bridge for the hourly run: pages an admin should own by now, with a plan or not. */
export async function keepPagesOwned(): Promise<void> {
  const pages = await db.query.brandSites.findMany({
    columns: { organizationId: true },
    where: {
      NOT: { organization: { members: ACTIVE_OWNER } },
      claimedAt: { isNotNull: true },
      organization: { members: ACTIVE_ADMIN },
      removedAt: { isNull: true },
    },
  });

  await Promise.all(pages.map(({ organizationId }) => keepOwned(organizationId)));
}
