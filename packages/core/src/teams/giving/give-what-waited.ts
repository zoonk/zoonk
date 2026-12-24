import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { giveLot, listLots } from "./give-out";

type OneTraining = { organizationId: string; trainingId: string };

export async function listGivings(
  tx: TransactionClient,
  { organizationId, trainingId }: OneTraining,
): Promise<string[]> {
  const live = await systemDb(tx, organizationId).teamsAssignment.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
    where: { kind: "training", stoppedAt: null, trainingId },
  });

  return live.map(({ id }) => id);
}

/**
 * Internal workflow bridge: whoever waited for the course in one more language gets it now. Run twice, it
 * gives and writes once.
 */
export async function giveWhatWaited({ organizationId, trainingId }: OneTraining): Promise<void> {
  const assignmentIds = await listGivings(prisma, { organizationId, trainingId });

  const lots = await Promise.all(
    assignmentIds.map(async (assignmentId) => {
      const some = await listLots(prisma, { assignmentId, organizationId });
      return some.map((personIds) => ({ assignmentId, personIds }));
    }),
  );

  // One after the other: two of them can hold the same people.
  await lots.flat().reduce<Promise<void>>(async (earlier, { assignmentId, personIds }) => {
    await earlier;

    await prisma.$transaction((tx) =>
      giveLot(tx, { assignmentId, now: new Date(), organizationId, personIds }),
    );
  }, Promise.resolve());
}
