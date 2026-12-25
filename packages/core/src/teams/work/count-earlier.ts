import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { findEarlierRows } from "../people/_utils/earlier-rows";
import { readToday } from "../people/_utils/read-today";
import { dropUnbegun } from "./_utils/drop-unbegun";
import { lockPeople } from "./_utils/lock-people";
import { giveMissing } from "./give-missing";

/**
 * Call it once a row has its account, which is when we learn they were there before. What they were given meanwhile
 * and have a good certificate for leaves their list, and `giveMissing` gives back what still comes around.
 */
export async function countEarlier(
  tx: TransactionClient,
  given: { now: Date; organizationId: string; personId: string; userId: string },
): Promise<void> {
  const { now, organizationId, personId, userId } = given;
  const db = systemDb(tx, organizationId);
  const nowOf = await findEarlierRows(db, [{ id: personId, userId }]);

  if (nowOf.size === 0) {
    return;
  }

  await lockPeople(tx, { organizationId, personIds: [personId] });
  const { today } = await readToday(db, now);

  const taken = await db.teamsProof.findMany({
    select: { trainingId: true },
    where: {
      OR: [{ validUntil: null }, { validUntil: { gte: today } }],
      correctedBy: { none: {} },
      personId: { in: [...nowOf.keys()] },
    },
  });

  const trainingIds = [...new Set(taken.flatMap(({ trainingId }) => trainingId ?? []))];

  await Promise.all(
    trainingIds.map((trainingId) => dropUnbegun(db, { personIds: [personId], trainingId })),
  );

  await giveMissing(tx, { now, organizationId, personIds: [personId] });
}
