import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { latest, toIsoDay } from "@zoonk/utils/calendar-day";
import { inTurn } from "../../_utils/in-turn";
import { endContractsOnClosing } from "../../contracts/end-contracts-on-closing";
import { lockPlanDays } from "../../contracts/held-plans";
import { writeZoonkHistory } from "../access/history";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { addClosing } from "../money/_utils/teams-bill-settings";
import { lockCompany } from "./_utils/lock-company";
import { findWhoCanAct, listGone, listOwnerless } from "./_utils/owners";
import { becomeOwner } from "./become-owner";
import { endPassedDays } from "./end-passed-days";
import { endStays } from "./stays";

type Company = { now: Date; organizationId: string };

/**
 * Whoever stays before whoever has a last day ahead, and then who has run it for the longest: since they got the role,
 * or since they came when it was theirs from the start.
 */
async function listNextOwners(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const people = await findWhoCanAct(tx, { organizationIds: [organizationId], roles: ["runs"] });

  return people
    .flatMap(({ id, leavesOn, roleSince, stays: [stay] }) =>
      stay
        ? [
            {
              came: stay.fromDay,
              id,
              leaves: Number(leavesOn !== null),
              since: latest(stay.fromDay, roleSince ?? stay.fromDay),
            },
          ]
        : [],
    )
    .toSorted(
      (a, b) =>
        a.leaves - b.leaves ||
        Number(a.since) - Number(b.since) ||
        Number(a.came) - Number(b.came) ||
        a.id.localeCompare(b.id),
    )
    .map(({ id }) => id);
}

/**
 * Whoever deleted their account stays on the list until somebody takes them out, with no account behind the name and
 * owning nothing. The free course and practice they used stay used.
 */
async function forgetGone(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const gone = await listGone(tx, organizationId);
  const userId = { in: gone.map((person) => person.userId) };

  if (gone.length === 0) {
    return [];
  }

  const client = systemDb(tx, organizationId);

  const theirs = await client.query.teamsPeople.findMany({
    columns: { id: true },
    where: { leftOn: { isNull: true }, userId },
  });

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

  return theirs.map(({ id }) => id);
}

/** Somebody's place ended with their account, and nobody took them out. */
export const ACCOUNT_GONE = "accountGone";

/**
 * With nobody left to run it, nobody could take them out, and the one free place would stay theirs. What they did
 * there stays on its record.
 */
async function endPlaces(
  tx: TransactionClient,
  { now, organizationId, personIds }: Company & { personIds: readonly string[] },
): Promise<void> {
  await endStays(tx, { now, organizationId, personIds });

  await inTurn(personIds, (aboutId) =>
    writeZoonkHistory(tx, {
      entry: { aboutId, after: null, before: null, what: ACCOUNT_GONE },
      organizationId,
    }),
  );
}

/** Whoever it asked to own or run it, said yes and only waited for a place. Owners come first. */
async function listWhoWaits(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const people = await findWhoCanAct(tx, {
    organizationIds: [organizationId],
    roles: ["owns", "runs"],
    waits: true,
  });

  return people.toSorted((a, b) => a.role.localeCompare(b.role)).map(({ id }) => id);
}

/** The first who still can. An account can go at any moment, and then nothing of it stays and the next one gets it. */
async function handOver(
  tx: TransactionClient,
  { now, organizationId, personIds }: Company & { personIds: readonly string[] },
): Promise<boolean> {
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true, leavesOn: true },
    where: { id: { in: [...personIds] } },
  });

  const lastDays = new Map(people.map(({ id, leavesOn }) => [id, leavesOn]));

  for (const personId of personIds) {
    // oxlint-disable-next-line no-await-in-loop -- The next one only if this one can't.
    if (await becomeOwner(tx, { now, organizationId, personId })) {
      // oxlint-disable-next-line no-await-in-loop -- The last thing it does.
      await oweMessages(tx, { about: personId, kind: "nowOwns", personIds: [personId] });

      const lastDay = lastDays.get(personId);

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await writeZoonkHistory(tx, {
        entry: {
          aboutId: personId,
          after: { role: "owns" },
          before: lastDay ? { day: toIsoDay(lastDay) } : null,
          what: "handOver",
        },
        organizationId,
      });

      return true;
    }
  }

  return false;
}

/** As its owner would have closed it. Our hourly job sends the last bill and ends the card in Stripe. */
async function closeOwnerless(
  tx: TransactionClient,
  { now, organizationId }: Company,
): Promise<void> {
  await lockPlanDays(tx, { headId: organizationId, product: "teams" });

  const client = systemDb(tx, organizationId);
  const isOpen = matching.teamsCompanies({ closedAt: { isNull: true } });

  if ((await client.$count(tables.teamsCompanies, isOpen)) === 0) {
    return;
  }

  // While it's open: once it closed, its contracts are over already.
  await endContractsOnClosing(tx, { now, organizationId });

  await client
    .update(tables.teamsCompanies)
    .set({ closedAt: now, closings: addClosing(now) })
    .where(isOpen);

  await writeZoonkHistory(tx, {
    entry: { after: null, before: null, what: "closeOwnerless" },
    organizationId,
  });
}

/**
 * First in whatever changes who's there or who may do what, under the company's lock. Whoever's last day passed is out,
 * and no company goes on without an owner: who has run it for the longest owns it from now, or else who was asked to
 * and waited for a place. With neither it closes, since nobody could stop what it pays: its plan is over at that
 * moment, and our hourly job ends its card in Stripe. It's done whole before what comes next, so that's the same
 * whoever finds it: once an account is gone, on our jobs, or as somebody comes in or changes a role.
 */
export async function settle(tx: TransactionClient, organizationId: string): Promise<void> {
  await lockCompany(tx, organizationId);
  // After the lock, so whoever came in while it waited came before it closed.
  const now = new Date();
  // Whoever's last day passed doesn't own it, get it or cost it anything.
  await endPassedDays(tx, { now, organizationId });
  const [ownerless] = await listOwnerless(tx, [organizationId]);
  // After its owners are read, so an account that goes in between can't act in this write once somebody else has it.
  const gone = await forgetGone(tx, organizationId);

  if (!ownerless) {
    return;
  }

  const next = await listNextOwners(tx, organizationId);

  if (await handOver(tx, { now, organizationId, personIds: next })) {
    return;
  }

  await endPlaces(tx, { now, organizationId, personIds: gone });
  const waiting = ownerless.closedAt ? [] : await listWhoWaits(tx, organizationId);

  if (!(await handOver(tx, { now, organizationId, personIds: waiting }))) {
    await closeOwnerless(tx, { now, organizationId });
  }
}

/** Before anybody comes in. Whether it's closed, by its owner or since nobody was left to own it. */
export async function isClosedOnceSettled(
  tx: TransactionClient,
  organizationId: string,
): Promise<boolean> {
  await settle(tx, organizationId);

  const { closedAt } = foundRow(
    await systemDb(tx, organizationId).query.teamsCompanies.findFirst({
      columns: { closedAt: true },
    }),
  );

  return closedAt !== null;
}

export const keepOwned = (organizationId: string): Promise<void> =>
  db.transaction((tx) => settle(tx, organizationId));
