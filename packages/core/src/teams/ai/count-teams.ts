import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { reachedWhere } from "../giving/_utils/reach-people";
import { byName } from "../people/_utils/by-name";

/** Each team and how many work in it, with nobody's name, for whoever writes the courses and their AI. */
export async function countTeams(
  tx: TransactionClient,
  organizationId: string,
): Promise<{ people: number; teams: { id: string; name: string; people: number }[] }> {
  const db = systemDb(tx, organizationId);
  const works = reachedWhere({ kind: "everyone" });

  const [people, groups] = await Promise.all([
    db.teamsPerson.count({ where: works }),
    db.teamsGroup.findMany({
      include: { _count: { select: { people: { where: { person: works } } } } },
    }),
  ]);

  return {
    people,
    teams: groups
      .toSorted(byName)
      .map(({ _count, id, name }) => ({ id, name, people: _count.people })),
  };
}

/** How many work in these teams today, each once, or everywhere with none named. */
export async function countInTeams(
  tx: TransactionClient,
  { groupIds, organizationId }: { groupIds: string[] | null; organizationId: string },
): Promise<number> {
  return systemDb(tx, organizationId).teamsPerson.count({
    where: reachedWhere(
      groupIds === null ? { kind: "everyone" } : { groupIds, kind: "some", personIds: [] },
    ),
  });
}
