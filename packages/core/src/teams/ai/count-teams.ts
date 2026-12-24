import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/** Each team and how many work in it, with nobody's name, for whoever writes the courses and their AI. */
export async function countTeams(
  tx: TransactionClient,
  organizationId: string,
): Promise<{ people: number; teams: { id: string; name: string; people: number }[] }> {
  const db = systemDb(tx, organizationId);
  const works = { approvedAt: { not: null }, leftOn: null, stays: { some: { toDay: null } } };

  const [people, groups] = await Promise.all([
    db.teamsPerson.count({ where: works }),
    db.teamsGroup.findMany({
      include: { _count: { select: { people: { where: { person: works } } } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
  ]);

  return {
    people,
    teams: groups.map(({ _count, id, name }) => ({ id, name, people: _count.people })),
  };
}
