import "server-only";
import { type TransactionClient, eq, sql, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { findTeachableCourse } from "./find-teachable-course";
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

  return systemDb(tx, organizationId)
    .query.teamsTrainings.findFirst({
      where: { id: trainingId },
      with: { editions: EDITIONS_IN_ORDER },
    })
    .then((row) => row ?? null);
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

/** With what its lessons are and which of them are written. */
export async function lockTeachableCourse(tx: TransactionClient, given: Given) {
  const kept = await lockKeptCourse(tx, given);
  const { organizationId } = given;
  return { ...kept, course: await findTeachableCourse(tx, { ...kept.edition, organizationId }) };
}

export async function countWhoTookIt(
  tx: TransactionClient,
  { organizationId, trainingId }: Given,
): Promise<number> {
  const works = await systemDb(tx, organizationId).$groups(
    tables.teamsWorks,
    { by: ["personId"] },
    matching.teamsWorks({
      doneOn: { isNotNull: true },
      kind: "training",
      person: { leftOn: { isNull: true } },
      trainingId,
    }),
  );

  return works.length;
}

export async function isGiven(
  tx: TransactionClient,
  { organizationId, trainingId }: Given,
): Promise<boolean> {
  const works = await systemDb(tx, organizationId).$count(
    tables.teamsWorks,
    eq(tables.teamsWorks.trainingId, trainingId),
  );

  return works > 0;
}
