import "server-only";
import { type SystemDb } from "../../access/system-db";
import { byName } from "./by-name";

const STILL_THERE = { leftOn: null, stays: { some: { toDay: null } } } as const;

type Named = { id: string; name: string };

/**
 * Narrows a query to whoever `findLeadsOf` may name this person for. `findLeadsOf` still answers: everybody who
 * leads a team is let through, since only one who leads it alone has nobody else.
 */
export async function whereTheyMayLead(
  db: SystemDb,
  { personId, runs }: { personId: string; runs: boolean },
) {
  const leads = await db.teamsGroupPerson.findMany({
    select: { groupId: true, personId: true },
    where: { leads: true, person: STILL_THERE },
  });

  const theirs = leads.filter((lead) => lead.personId === personId);

  return {
    OR: [
      { groups: { some: { groupId: { in: theirs.map(({ groupId }) => groupId) } } } },
      ...(runs
        ? [
            { groups: { none: { groupId: { in: leads.map(({ groupId }) => groupId) } } } },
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
    db.teamsGroupPerson.findMany({
      include: { person: { select: { id: true, name: true } } },
      where: {
        group: { people: { some: { personId: { in: ids } } } },
        leads: true,
        person: STILL_THERE,
      },
    }),
    db.teamsGroupPerson.findMany({ where: { personId: { in: ids } } }),
    db.teamsPerson.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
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
