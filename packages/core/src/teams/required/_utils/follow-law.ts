import { isDeepStrictEqual } from "node:util";
import "server-only";
import { type TeamsAssignment, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { getClock, listClocks } from "../../../requirements/clocks";
import { systemDb } from "../../access/system-db";
import { giveOut } from "../../giving/give-out";
import { lockKeptTraining } from "../../trainings/lock-training";
import { type PlacedCompany, type ReadLaw, findLawHeld, toPersonReader } from "../law-reader";

/** How often a law asks it again of whoever got this giving. */
function countMonths({ lawGroup }: Pick<TeamsAssignment, "lawGroup">, law: ReadLaw): number | null {
  return getClock(law.card, toPersonReader(law, { lawGroup, leads: false })).everyMonths;
}

/**
 * Once the company says it's under another of a law's schedules, or in another place, what follows the law follows its
 * new dates: the round of what was given as the law asks, and the day of each next time nobody began. A round the
 * company set by itself stays, and so does a day it picked and every record.
 */
export async function followLaw(
  tx: TransactionClient,
  {
    after,
    before,
    now,
    organizationId,
    trainingId,
    userId,
  }: {
    after: ReadLaw;
    before: ReadLaw;
    now: Date;
    organizationId: string;
    trainingId: string;
    userId: string;
  },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  const given = await db.query.teamsAssignments.findMany({
    orderBy: { id: "asc" },
    where: { kind: "training", stoppedAt: { isNull: true }, trainingId },
  });

  const byLaw = given.filter((one) => one.everyMonths === countMonths(one, before));

  await inTurn(byLaw, (one) =>
    db
      .update(tables.teamsAssignments)
      .set({ everyMonths: countMonths(one, after) })
      .where(eq(tables.teamsAssignments.id, one.id)),
  );

  // One given once comes back too, when its certificate ends. In turn, since two of them can hold the same people.
  await inTurn(given, ({ id: assignmentId }) =>
    giveOut(tx, { assignmentId, isRescheduled: true, now, organizationId, userId }),
  );
}

/**
 * A company that moved, or said where it is, has every law of its place read there from now on. One that's for people
 * somewhere else stays, and so does one the new place doesn't have.
 */
export async function followMove(
  tx: TransactionClient,
  {
    before,
    now,
    organizationId,
    userId,
  }: { before: PlacedCompany; now: Date; organizationId: string; userId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const company = await db.query.teamsCompanies.findFirst().then(foundRow);

  if (company.country === before.country && company.region === before.region) {
    return;
  }

  const trainings = await db.query.teamsTrainings.findMany({
    orderBy: { id: "asc" },
    where: { cardId: { isNotNull: true }, lawPlace: { isNull: true }, state: { ne: "retired" } },
  });

  await inTurn(trainings, async ({ id: trainingId, ...training }) => {
    const [was, is] = [before, company].map((one) => findLawHeld(one, training));

    if (
      was &&
      is &&
      !isDeepStrictEqual(listClocks(was.card, was.reader), listClocks(is.card, is.reader))
    ) {
      await lockKeptTraining(tx, { organizationId, trainingId });
      await followLaw(tx, { after: is, before: was, now, organizationId, trainingId, userId });
    }
  });
}
