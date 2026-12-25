import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { endContractsOnClosing } from "../../contracts/end-contracts-on-closing";
import { lockPlanDays } from "../../contracts/held-plans";
import { writeZoonkHistory } from "../access/history";
import { systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { addClosing } from "../money/_utils/teams-bill-settings";
import { giveRole } from "./_utils/give-role";
import { lockCompany } from "./_utils/lock-company";
import { CAN_ACT, listOwnerless } from "./_utils/owners";

type Company = { now: Date; organizationId: string };

/** Who has run it for the longest: since they got the role, or since they came when it was theirs from the start. */
async function findNextOwner(
  tx: TransactionClient,
  organizationId: string,
): Promise<string | null> {
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true, roleSince: true },
    where: { ...CAN_ACT, role: "runs" },
    with: { stays: { columns: { fromDay: true }, where: { toDay: { isNull: true } } } },
  });

  const [first] = people
    .flatMap(({ id, roleSince, stays: [stay] }) =>
      stay
        ? [{ came: stay.fromDay, id, since: latest(stay.fromDay, roleSince ?? stay.fromDay) }]
        : [],
    )
    .toSorted(
      (a, b) =>
        Number(a.since) - Number(b.since) ||
        Number(a.came) - Number(b.came) ||
        a.id.localeCompare(b.id),
    );

  return first?.id ?? null;
}

async function handOverTo(
  tx: TransactionClient,
  { now, organizationId, personId }: Company & { personId: string },
): Promise<void> {
  await giveRole(systemDb(tx, organizationId), { now, personId, role: "owns" });
  await oweMessages(tx, { about: personId, kind: "nowOwns", personIds: [personId] });

  await writeZoonkHistory(tx, {
    entry: { aboutId: personId, after: { role: "owns" }, before: null, what: "handOver" },
    organizationId,
  });
}

/** As its owner would have closed it. Our hourly job sends the last bill and ends the card in Stripe. */
async function closeOwnerless(
  tx: TransactionClient,
  { now, organizationId }: Company,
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
 * No company is left without an owner: who has run it for the longest owns it from now, and with nobody to run it, it
 * closes, since nobody could stop what it pays. Whoever deletes their account calls it in that write, and our hourly
 * job calls it for any that ended up without one some other way.
 */
export async function keepOwned(
  tx: TransactionClient,
  { now, organizationId }: Company,
): Promise<void> {
  await lockCompany(tx, organizationId);

  // Read after the lock, so somebody who left a moment ago isn't who gets it.
  if ((await listOwnerless(tx, [organizationId])).length === 0) {
    return;
  }

  const personId = await findNextOwner(tx, organizationId);

  await (personId
    ? handOverTo(tx, { now, organizationId, personId })
    : closeOwnerless(tx, { now, organizationId }));
}
