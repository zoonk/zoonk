import "server-only";
import { type TransactionClient, eq, matching, tables } from "@zoonk/db";
import { endContractsOnClosing } from "../../contracts/end-contracts-on-closing";
import { lockPlanDays } from "../../contracts/held-plans";
import { writeZoonkHistory } from "../access/history";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { addClosing } from "../money/_utils/teams-bill-settings";
import { lockCompany } from "./_utils/lock-company";

/** Let in and there now, as whoever presses anything has to be. */
const CAN_ACT = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
  stays: { toDay: { isNull: true } },
} as const;

/** Who has run it for the longest, with an account to do it with. */
async function findNextOwner(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<string | null> {
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true, userId: true },
    where: { ...CAN_ACT, role: "runs", userId: { ne: userId } },
    with: { stays: { columns: { fromDay: true }, where: { toDay: { isNull: true } } } },
  });

  const [first] = people
    .flatMap(({ id, stays: [stay], userId: account }) =>
      stay && account ? [{ id, since: stay.fromDay }] : [],
    )
    .toSorted((a, b) => Number(a.since) - Number(b.since) || a.id.localeCompare(b.id));

  return first?.id ?? null;
}

async function hasOtherOwner(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<boolean> {
  const owners = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { userId: true },
    where: { ...CAN_ACT, role: "owns" },
  });

  return owners.some(({ userId: account }) => account !== null && account !== userId);
}

async function handOverTo(
  tx: TransactionClient,
  {
    leaverId,
    organizationId,
    personId,
  }: { leaverId: string; organizationId: string; personId: string },
): Promise<void> {
  const client = systemDb(tx, organizationId);

  await client
    .update(tables.teamsPeople)
    .set({ role: "owns" })
    .where(eq(tables.teamsPeople.id, personId));

  // Still on its list until somebody takes them out, with no account to do anything.
  await client
    .update(tables.teamsPeople)
    .set({ role: "learns" })
    .where(eq(tables.teamsPeople.id, leaverId));

  await oweMessages(tx, { about: personId, kind: "nowOwns", personIds: [personId] });

  await writeZoonkHistory(tx, {
    entry: { aboutId: personId, after: { role: "owns" }, before: null, what: "handOver" },
    organizationId,
  });
}

/** As its owner would have closed it. Our hourly job sends the last bill and ends the card in Stripe. */
async function closeOwnerless(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  await lockPlanDays(tx, { headId: organizationId, product: "teams" });

  const closed = await systemDb(tx, organizationId)
    .update(tables.teamsCompanies)
    .set({ closedAt: now, closings: addClosing(now) })
    .where(matching.teamsCompanies({ closedAt: { isNull: true } }));

  if (closed.rowCount) {
    await endContractsOnClosing(tx, { now, organizationId });

    await writeZoonkHistory(tx, {
      entry: { after: null, before: null, what: "closeOwnerless" },
      organizationId,
    });
  }
}

/**
 * Whoever deletes their account can't be charged for a company nobody can stop. The one who has run it for the longest
 * owns it from now, and with nobody else to run it, it closes.
 */
export async function leaveCompanies(tx: TransactionClient, userId: string): Promise<void> {
  const owned = await everyCompanyDb(tx).query.teamsPeople.findMany({
    columns: { id: true, organizationId: true },
    orderBy: { organizationId: "asc" },
    where: { leftOn: { isNull: true }, role: "owns", userId },
  });

  for (const { id: leaverId, organizationId } of owned) {
    // oxlint-disable-next-line no-await-in-loop -- Each company is locked in turn, in one order.
    await leaveCompany(tx, { leaverId, organizationId, userId });
  }
}

async function leaveCompany(
  tx: TransactionClient,
  {
    leaverId,
    organizationId,
    userId,
  }: { leaverId: string; organizationId: string; userId: string },
): Promise<void> {
  await lockCompany(tx, organizationId);

  if (await hasOtherOwner(tx, { organizationId, userId })) {
    return;
  }

  const personId = await findNextOwner(tx, { organizationId, userId });

  await (personId
    ? handOverTo(tx, { leaverId, organizationId, personId })
    : closeOwnerless(tx, { now: new Date(), organizationId }));
}
