import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readToday } from "../people/_utils/read-today";
import { withGoodUntil } from "../required/_utils/good-until";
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
  const nowOf = await db.findEarlier([{ id: personId, userId }]);

  if (nowOf.size === 0) {
    return;
  }

  await lockPeople(tx, { organizationId, personIds: [personId] });
  const { today } = await readToday(db, now);

  const taken = await db.query.teamsProofs.findMany({
    where: { correctedBy: false, personId: { in: [...nowOf.keys()] } },
  });

  const good = (await withGoodUntil(db, taken)).filter(
    ({ validUntil }) => !validUntil || validUntil >= today,
  );

  const trainingIds = [...new Set(good.flatMap(({ trainingId }) => trainingId ?? []))];

  await Promise.all(
    trainingIds.map((trainingId) => dropUnbegun(db, { personIds: [personId], trainingId })),
  );

  await giveMissing(tx, { now, organizationId, personIds: [personId] });
}
