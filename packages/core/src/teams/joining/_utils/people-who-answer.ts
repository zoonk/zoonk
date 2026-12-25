import "server-only";
import { type SystemDb } from "../../access/system-db";

export async function findWhoAnswers(db: SystemDb, groupId: string | null): Promise<string[]> {
  const people = await db.query.teamsPeople.findMany({
    columns: { id: true },
    where: {
      OR: [
        { role: { in: ["runs", "owns"] } },
        ...(groupId ? [{ groups: { groupId, leads: true } }] : []),
      ],
      leftOn: { isNull: true },
      stays: { toDay: { isNull: true } },
    },
  });

  return people.map(({ id }) => id);
}
