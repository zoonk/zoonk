import { type Filter, asc } from "@zoonk/db";
import "server-only";
import { type SystemDb } from "../../access/system-db";
import { byName } from "./by-name";

const STILL_THERE = {
  leftOn: { isNull: true },
  stays: { toDay: { isNull: true } },
} satisfies Filter<"teamsPeople">;

type Named = { id: string; name: string };

/**
 * Narrows a query to whoever `findLeadsOf` may name this person for. `findLeadsOf` still answers: everybody who
 * leads a team is let through, since only one who leads it alone has nobody else.
 */
export async function whereTheyMayLead(
  db: SystemDb,
  { personId, runs }: { personId: string; runs: boolean },
): Promise<Filter<"teamsPeople">> {
  const leads = await db.query.teamsGroupPeople.findMany({
    columns: { groupId: true, personId: true },
    where: { leads: true, person: STILL_THERE },
  });

  const theirs = leads.filter((lead) => lead.personId === personId);

  return {
    OR: [
      { groups: { groupId: { in: theirs.map(({ groupId }) => groupId) } } },
      ...(runs
        ? [
            { NOT: { groups: { groupId: { in: leads.map(({ groupId }) => groupId) } } } },
            { id: { in: leads.map((lead) => lead.personId) } },
          ]
        : []),
    ],
  };
}

export async function findLeadsOf(
  db: SystemDb,
  personIds: readonly string[],
): Promise<Map<string, Named[]>> {
  const ids = [...new Set(personIds)];

  const [leads, members, runners] = await Promise.all([
    db.query.teamsGroupPeople.findMany({
      where: {
        group: { people: { personId: { in: [...ids] } } },
        leads: true,
        person: STILL_THERE,
      },
      with: { person: { columns: { id: true, name: true } } },
    }),
    db.query.teamsGroupPeople.findMany({ where: { personId: { in: [...ids] } } }),
    db.query.teamsPeople.findMany({
      columns: { id: true, name: true },
      orderBy: (row) => [asc(row.role), asc(row.name), asc(row.id)],
      where: { ...STILL_THERE, role: { in: ["runs", "owns"] } },
    }),
  ]);

  return new Map(
    ids.map((personId) => {
      const groups = new Set(
        members.filter((member) => member.personId === personId).map(({ groupId }) => groupId),
      );

      const theirs = leads
        .filter((lead) => lead.personId !== personId && groups.has(lead.groupId))
        .map(({ person }) => person)
        .toSorted(byName);

      const unique = [...new Map(theirs.map((lead) => [lead.id, lead])).values()];

      return [
        personId,
        unique.length > 0 ? unique : runners.filter(({ id }) => id !== personId),
      ] as const;
    }),
  );
}
