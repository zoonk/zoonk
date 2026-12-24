import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/**
 * A training held until the write ends, so an answer, a yes and the reading of its documents take turns. Null for
 * one that isn't the company's.
 */
export async function lockTraining(
  tx: TransactionClient,
  { organizationId, trainingId }: { organizationId: string; trainingId: string },
) {
  await tx.$queryRaw`
    SELECT 1 FROM teams_trainings
    WHERE id = ${trainingId}::uuid AND organization_id = ${organizationId}::uuid FOR NO KEY UPDATE`;

  return systemDb(tx, organizationId).teamsTraining.findFirst({
    include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    where: { id: trainingId },
  });
}

/** How many people finished it, for whoever is about to tell them what changed. */
export async function countWhoTookIt(
  tx: TransactionClient,
  { organizationId, trainingId }: { organizationId: string; trainingId: string },
): Promise<number> {
  const works = await systemDb(tx, organizationId).teamsWork.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: { doneOn: { not: null }, kind: "training", person: { leftOn: null }, trainingId },
  });

  return works.length;
}

/** Somebody has it, finished or not, so its lessons aren't only words on a draft anymore. */
export async function isGiven(
  tx: TransactionClient,
  { organizationId, trainingId }: { organizationId: string; trainingId: string },
): Promise<boolean> {
  const works = await systemDb(tx, organizationId).teamsWork.count({ where: { trainingId } });
  return works > 0;
}
