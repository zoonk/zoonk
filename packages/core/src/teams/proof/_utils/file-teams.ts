import { asc } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { findEveryRow } from "../../people/_utils/every-row";
import { nameTeams } from "../../people/_utils/name-teams";

/** Whoever is in a team, by every row of theirs, and the teams of each by the row they have now. */
export async function readTeams(db: PeopleDb, groupId: string | null) {
  const groups = await db.query.teamsGroups.findMany({
    columns: { id: true, name: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    with: { people: { columns: { personId: true } } },
  });

  const only = groups.find(({ id }) => id === groupId) ?? null;
  const memberIds = only?.people.map(({ personId }) => personId) ?? [];

  const teamsOf = nameTeams(groups);

  return {
    name: only?.name ?? null,
    namesOf: (personId: string): string[] =>
      groupId || groups.length < 2 ? [] : teamsOf(personId),
    /** Null: everybody. */
    only: groupId ? { members: new Set(memberIds), rows: await findEveryRow(db, memberIds) } : null,
  };
}
