import "server-only";
import { sql, type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { EDITIONS_IN_ORDER } from "./in-order";

type Given = { organizationId: string; trainingId: string };

/**
 * Held until the write ends, so an answer, a yes and the reading of its documents take turns. Null for one
 * that isn't the company's.
 */
export async function lockTraining(tx: TransactionClient, { organizationId, trainingId }: Given) {
  await tx.execute(sql`
    SELECT 1 FROM teams_trainings
    WHERE id = ${trainingId}::uuid AND organization_id = ${organizationId}::uuid FOR NO KEY UPDATE`);

  return systemDb(tx, organizationId).teamsTraining.findFirst({
    include: { editions: EDITIONS_IN_ORDER },
    where: { id: trainingId },
  });
}

/** Locked too. One the company put away isn't there for whoever changes it. */
export async function lockKeptTraining(tx: TransactionClient, given: Given) {
  const training = await lockTraining(tx, given);
  return training && training.state !== "retired" ? training : notThere();
}

/** `edition` is the course in its first language, which a law's course the company took as it is doesn't have. */
export async function lockKeptCourse(tx: TransactionClient, given: Given) {
  const training = await lockKeptTraining(tx, given);
  const [edition] = training.editions;
  return edition ? { edition, training } : notThere();
}

export async function countWhoTookIt(
  tx: TransactionClient,
  { organizationId, trainingId }: Given,
): Promise<number> {
  const works = await systemDb(tx, organizationId).teamsWork.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: { doneOn: { not: null }, kind: "training", person: { leftOn: null }, trainingId },
  });

  return works.length;
}

export async function isGiven(
  tx: TransactionClient,
  { organizationId, trainingId }: Given,
): Promise<boolean> {
  const works = await systemDb(tx, organizationId).teamsWork.count({ where: { trainingId } });
  return works > 0;
}
