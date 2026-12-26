import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { systemDb } from "../../access/system-db";
import { giveOut } from "../../giving/give-out";
import { lockKeptTraining } from "../../trainings/lock-training";
import { readLawRound } from "../law-reader";

type OneCompany = { now: Date; organizationId: string; userId: string };

/**
 * After any change of what a law's dates turn on, they're what the law says today, whatever they were: how often what was
 * given by it comes back, and the day of each next time nobody began. A round the company set by itself stays, and so
 * does a day it picked and every record.
 */
export async function followLaw(
  tx: TransactionClient,
  { now, organizationId, trainingId, userId }: OneCompany & { trainingId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const training = await lockKeptTraining(tx, { organizationId, trainingId });

  const [company, given] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsAssignments.findMany({
      orderBy: { id: "asc" },
      where: {
        kind: "training",
        newsVersion: { isNull: true },
        stoppedAt: { isNull: true },
        trainingId,
      },
    }),
  ]);

  // In turn, since two of them can hold the same people. One given once comes back too, when its certificate ends.
  await inTurn(given, async ({ id: assignmentId, isRoundPicked, lawGroup }) => {
    if (!isRoundPicked) {
      await db
        .update(tables.teamsAssignments)
        .set({ everyMonths: readLawRound(company, { lawGroup, said: [], training }).everyMonths })
        .where(eq(tables.teamsAssignments.id, assignmentId));
    }

    await giveOut(tx, { assignmentId, isRescheduled: true, now, organizationId, userId });
  });
}

/** Once the company said where it is. A law it follows for people somewhere else stays as it is. */
export async function followLaws(tx: TransactionClient, company: OneCompany): Promise<void> {
  const trainings = await systemDb(tx, company.organizationId).query.teamsTrainings.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { cardId: { isNotNull: true }, lawPlace: { isNull: true }, state: { ne: "retired" } },
  });

  await inTurn(trainings, ({ id: trainingId }) => followLaw(tx, { ...company, trainingId }));
}
