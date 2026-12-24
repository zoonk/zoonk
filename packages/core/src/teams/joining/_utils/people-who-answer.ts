import "server-only";
import { type SystemDb } from "../../access/system-db";

export async function findWhoAnswers(db: SystemDb, groupId: string | null): Promise<string[]> {
  const people = await db.teamsPerson.findMany({
    select: { id: true },
    where: {
      OR: [
        { role: { in: ["runs", "owns"] } },
        ...(groupId ? [{ groups: { some: { groupId, leads: true } } }] : []),
      ],
      leftOn: null,
      stays: { some: { toDay: null } },
    },
  });

  return people.map(({ id }) => id);
}
