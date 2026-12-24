import { type PeopleDb } from "../../access/company-db";
import { normalizeHeader } from "../list/column-words";

type Member = { groupId: string; leads: boolean; personId: string };

type InTeams = {
  id: string;
  /** Whoever leads them, by name or email, as the list says. */
  lead: string | null;
  teams: readonly string[];
};

async function findTeams(db: PeopleDb, names: readonly string[]) {
  const existing = await db.teamsGroup.findMany({ select: { id: true, name: true } });
  const known = new Set(existing.map(({ name }) => normalizeHeader(name)));

  const missing = new Map(
    names
      .filter((name) => !known.has(normalizeHeader(name)))
      .map((name) => [normalizeHeader(name), name]),
  );

  const made = await db.teamsGroup.createManyAndReturn({
    data: [...missing.values()].map((name) => ({ name })),
  });

  return {
    idOf: new Map([...existing, ...made].map(({ id, name }) => [normalizeHeader(name), id])),
    made: made.map(({ id }) => id),
  };
}

/** One person by the name or the email a list gives for whoever leads. A name two people have is nobody's. */
async function findLeads(db: PeopleDb, written: readonly string[]) {
  if (written.length === 0) {
    return new Map<string, string>();
  }

  const people = await db.teamsPerson.findMany({
    select: { email: true, id: true, name: true },
    where: { approvedAt: { not: null }, leftOn: null },
  });

  const byName = Map.groupBy(people, ({ name }) => normalizeHeader(name));
  const byEmail = new Map(people.flatMap(({ email, id }) => (email ? [[email, id] as const] : [])));

  return new Map(
    written.flatMap((text) => {
      const named = byName.get(normalizeHeader(text)) ?? [];
      const id = byEmail.get(text.toLowerCase()) ?? (named.length === 1 ? named[0]?.id : undefined);
      return id ? [[text, id] as const] : [];
    }),
  );
}

/** Puts people in the teams of a list, making the ones that don't exist, with whoever it says leads them. */
export async function addToTeams(
  db: PeopleDb,
  { people, today }: { people: readonly InTeams[]; today: Date },
): Promise<{ groups: string[]; joined: Member[] }> {
  const { idOf, made } = await findTeams(db, [...new Set(people.flatMap(({ teams }) => teams))]);

  const leadOf = await findLeads(db, [
    ...new Set(people.flatMap(({ lead }) => (lead ? [lead] : []))),
  ]);

  const members = people.flatMap(({ id: personId, lead, teams }) =>
    teams.flatMap((team): Member[] => {
      const groupId = idOf.get(normalizeHeader(team));
      const leadId = lead ? leadOf.get(lead) : undefined;

      return groupId
        ? [
            { groupId, leads: false, personId },
            ...(leadId && leadId !== personId ? [{ groupId, leads: true, personId: leadId }] : []),
          ]
        : [];
    }),
  );

  const keyOf = ({ groupId, personId }: Pick<Member, "groupId" | "personId">) =>
    `${groupId}:${personId}`;

  // Somebody can lead the team they're in, so the row that says they lead is the one that stays.
  const wanted = new Map(
    members.toSorted((a, b) => Number(a.leads) - Number(b.leads)).map((one) => [keyOf(one), one]),
  );

  const already = await db.teamsGroupPerson.findMany({
    where: { groupId: { in: [...new Set(members.map(({ groupId }) => groupId))] } },
  });

  const had = new Set(already.map((member) => keyOf(member)));
  const joined = [...wanted.values()].filter((member) => !had.has(keyOf(member)));

  await db.teamsGroupPerson.createMany({
    data: joined.map((member) => ({ ...member, joinedOn: today })),
    skipDuplicates: true,
  });

  return { groups: made, joined };
}

/** Whoever a list puts in one other team left the one they were in, when they were in just one. */
export async function moveTo(
  db: PeopleDb,
  { joined, people }: { joined: readonly Member[]; people: readonly string[] },
): Promise<Member[]> {
  const members = await db.teamsGroupPerson.findMany({ where: { personId: { in: [...people] } } });

  const isNew = new Set(joined.map(({ groupId, personId }) => `${groupId}:${personId}`));

  const before = members.filter(({ groupId, personId }) => !isNew.has(`${groupId}:${personId}`));

  const left = [...Map.groupBy(before, ({ personId }) => personId).values()]
    .filter((own) => own.length === 1)
    .flat()
    .filter(({ personId }) => joined.some((member) => member.personId === personId))
    .map(({ groupId, leads, personId }) => ({ groupId, leads, personId }));

  await Promise.all(
    left.map(({ groupId, personId }) =>
      db.teamsGroupPerson.deleteMany({ where: { groupId, personId } }),
    ),
  );

  return left;
}
