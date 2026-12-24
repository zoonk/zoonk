import "server-only";
import { type SystemDb } from "../../access/system-db";

const STILL_THERE = { leftOn: null, stays: { some: { toDay: null } } } as const;

type Named = { id: string; name: string };

/** Who leads each of them: whoever leads a team of theirs, or whoever runs the company when nobody does. */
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
        .toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

      const unique = [...new Map(theirs.map((lead) => [lead.id, lead])).values()];

      return [
        personId,
        unique.length > 0 ? unique : runners.filter(({ id }) => id !== personId),
      ] as const;
    }),
  );
}
