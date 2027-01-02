import { asc } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";

/** Only somebody with something to hand over needs it handed over, and few people of a long list have. */
export async function findWhoHolds(db: SystemDb, personIds: readonly string[]): Promise<string[]> {
  const ids = { in: [...personIds] };

  const holders = await db.query.teamsPeople.findMany({
    columns: { id: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      OR: [
        { answersFor: true },
        { alsoAnswersFor: true },
        { buddyOf: true },
        { checks: true },
        { groups: { leads: true } },
        { keeps: true },
        { linksMade: { stoppedAt: { isNull: true } } },
        { notesToAnswer: { answeredAt: { isNull: true } } },
      ],
      id: ids,
    },
  });

  return holders.map(({ id }) => id);
}
