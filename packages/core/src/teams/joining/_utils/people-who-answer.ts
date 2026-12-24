import "server-only";
import { type SystemDb } from "../../access/system-db";

/** Who may say yes to somebody: whoever runs the company, and whoever leads the team they'd be in. */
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
