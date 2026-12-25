import "server-only";
import { matching, tables, type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { reachedWhere } from "../giving/_utils/reach-people";
import { byName } from "../people/_utils/by-name";

/** With nobody's name, for whoever writes the courses and their AI. */
export async function countTeams(
  tx: TransactionClient,
  organizationId: string,
): Promise<{ people: number; teams: { id: string; name: string; people: number }[] }> {
  const db = systemDb(tx, organizationId);
  const works = reachedWhere({ kind: "everyone" });

  const [people, groups] = await Promise.all([
    db.$count(tables.teamsPeople, matching.teamsPeople(works)),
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
