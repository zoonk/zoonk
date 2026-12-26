import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { matching } from "../access/matching";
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

  const [people, groups, counts] = await Promise.all([
    db.$count(tables.teamsPeople, matching.teamsPeople(works)),
    db.query.teamsGroups.findMany(),
    db.$groups(
      tables.teamsGroupPeople,
      { by: ["groupId"] },
      matching.teamsGroupPeople({ person: works }),
    ),
  ]);

  const peopleIn = new Map(counts.map(({ count, groupId }) => [groupId, count]));

  return {
    people,
    teams: groups
      .toSorted(byName)
      .map(({ id, name }) => ({ id, name, people: peopleIn.get(id) ?? 0 })),
  };
}

export async function countInTeams(
  tx: TransactionClient,
  { groupIds, organizationId }: { groupIds: string[] | null; organizationId: string },
): Promise<number> {
  return systemDb(tx, organizationId).$count(
    tables.teamsPeople,
    matching.teamsPeople(
      reachedWhere(
        groupIds === null ? { kind: "everyone" } : { groupIds, kind: "some", personIds: [] },
      ),
    ),
  );
}
