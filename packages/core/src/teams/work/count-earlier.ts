import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { dropUnbegun } from "./_utils/drop-unbegun";
import { lockPeople } from "./_utils/lock-people";
import { giveMissing } from "./give-missing";

/**
 * Call it once a row has its account, which is when we learn they were there before. What they were given meanwhile
 * and took before leaves their list, and `giveMissing` gives back what still comes around.
 */
export async function countEarlier(
  tx: TransactionClient,
  given: { now: Date; organizationId: string; personId: string; userId: string },
): Promise<void> {
  const { now, organizationId, personId, userId } = given;
  const db = systemDb(tx, organizationId);
  const nowOf = await db.findEarlier([{ id: personId, userId }]);

  if (nowOf.size === 0) {
    return;
  }

  await lockPeople(tx, { organizationId, personIds: [personId] });

  const taken = await db.query.teamsProofs.findMany({
    columns: { trainingId: true },
    where: { correctedBy: false, personId: { in: [...nowOf.keys()] } },
  });

  const trainingIds = [...new Set(taken.flatMap(({ trainingId }) => trainingId ?? []))];

  await Promise.all(
    trainingIds.map((trainingId) => dropUnbegun(db, { personIds: [personId], trainingId })),
  );

  await giveMissing(tx, { now, organizationId, personIds: [personId] });
}
