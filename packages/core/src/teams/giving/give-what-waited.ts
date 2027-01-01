import "server-only";
import { type TransactionClient, asc, db } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { inTurn } from "../../_utils/in-turn";
import { systemDb } from "../access/system-db";
import { findReachedPeople } from "../work/find-reached-people";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";

type OneTraining = { organizationId: string; trainingId: string };

export async function listGivings(
  tx: TransactionClient,
  { organizationId, trainingId }: OneTraining,
): Promise<string[]> {
  const live = await systemDb(tx, organizationId).query.teamsAssignments.findMany({
    columns: { id: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { kind: "training", stoppedAt: { isNull: true }, trainingId },
  });

  return live.map(({ id }) => id);
}

/**
 * Internal workflow bridge: whoever waited for the course, or for one more language of it, gets it now as if it were
 * given today. Run twice, it gives and writes once.
 */
export async function giveWhatWaited({ organizationId, trainingId }: OneTraining): Promise<void> {
  const assignmentIds = await listGivings(db, { organizationId, trainingId });

  const client = systemDb(db, organizationId);
  const reached = await Promise.all(assignmentIds.map((id) => findReachedPeople(client, id)));

  await inTurn(chunk([...new Set(reached.flat())], GIVE_LOT), (personIds) =>
    db.transaction((tx) => giveMissing(tx, { now: new Date(), organizationId, personIds })),
  );
}
