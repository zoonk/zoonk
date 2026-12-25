import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { endContractsOnClosing } from "../../contracts/end-contracts-on-closing";
import { lockPlanDays } from "../../contracts/held-plans";
import { writeZoonkHistory } from "../access/history";
import { systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { addClosing } from "../money/_utils/teams-bill-settings";
import { giveRole } from "./_utils/give-role";
import { lockCompany } from "./_utils/lock-company";
import { findWhoCanAct, listGone, listOwnerless } from "./_utils/owners";

type Company = { now: Date; organizationId: string };

/** Who has run it for the longest: since they got the role, or since they came when it was theirs from the start. */
async function findNextOwner(
  tx: TransactionClient,
  organizationId: string,
): Promise<string | null> {
  const people = await findWhoCanAct(tx, { organizationIds: [organizationId], roles: ["runs"] });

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

/**
 * Whoever deleted their account stays on the list until somebody takes them out, with no account behind the name and
 * owning nothing. The free course and practice they used stay used.
 */
async function forgetGone(tx: TransactionClient, organizationId: string): Promise<void> {
  const gone = await listGone(tx, organizationId);
  const userId = { in: gone.map((person) => person.userId) };

  if (gone.length === 0) {
    return;
  }

  const client = systemDb(tx, organizationId);

  await client
    .update(tables.teamsPeople)
    .set({ role: "learns", roleSince: null })
    .where(matching.teamsPeople({ role: "owns", userId }));

  await client
    .update(tables.teamsPeople)
    .set({ userId: null })
    .where(matching.teamsPeople({ userId }));

  await client
    .update(tables.teamsCompanies)
    .set({ freeCourseById: randomUUID() })
    .where(matching.teamsCompanies({ freeCourseById: userId }));

  await client
    .update(tables.teamsCompanies)
    .set({ freePracticeById: randomUUID() })
    .where(matching.teamsCompanies({ freePracticeById: userId }));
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

async function passOn(tx: TransactionClient, { now, organizationId }: Company): Promise<void> {
  await lockCompany(tx, organizationId);
  await forgetGone(tx, organizationId);

  // Read after the lock, so somebody who left a moment ago isn't who gets it.
  if ((await listOwnerless(tx, [organizationId])).length === 0) {
    return;
  }

  const personId = await findNextOwner(tx, organizationId);

  await (personId
    ? handOverTo(tx, { now, organizationId, personId })
    : closeOwnerless(tx, { now, organizationId }));
}

/**
 * No company is left without an owner: who has run it for the longest owns it from now, and with nobody to run it, it
 * closes, since nobody could stop what it pays. It runs once somebody's account is gone, and our hourly job runs it
 * for any company that ended up without an owner some other way.
 */
export const keepOwned = (organizationId: string): Promise<void> =>
  db.transaction((tx) => passOn(tx, { now: new Date(), organizationId }));
