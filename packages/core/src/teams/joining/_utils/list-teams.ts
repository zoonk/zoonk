import { tables } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { matching } from "../../access/matching";
import { type SystemDb } from "../../access/system-db";
import { normalizeHeader } from "../list/column-words";
import { normalizeName } from "../list/person-name";
import { type Member } from "./list-contract";

type InTeams = { id: string; teams: readonly string[] };

async function findTeams(db: SystemDb, names: readonly string[]) {
  const existing = await db.query.teamsGroups.findMany({ columns: { id: true, name: true } });
  const known = new Set(existing.map(({ name }) => normalizeHeader(name)));

  const missing = new Map(
    names
      .filter((name) => !known.has(normalizeHeader(name)))
      .map((name) => [normalizeHeader(name), name]),
  );

  const made =
    missing.size === 0
      ? []
      : await db
          .insert(tables.teamsGroups)
          .values([...missing.values()].map((name) => ({ name })))
          .returning();

  return {
    idOf: new Map([...existing, ...made].map(({ id, name }) => [normalizeHeader(name), id])),
    made: made.map(({ id }) => id),
  };
}

/** By name or email. A name two people have is nobody's. */
async function findLeads(db: SystemDb, written: readonly string[]) {
  if (written.length === 0) {
    return new Map<string, string>();
  }

  const people = await db.query.teamsPeople.findMany({
    columns: { email: true, id: true, name: true },
    where: { approvedAt: { isNotNull: true }, leftOn: { isNull: true } },
  });

  const byName = Map.groupBy(people, ({ name }) => normalizeName(name));
  const byEmail = new Map(people.flatMap(({ email, id }) => (email ? [[email, id] as const] : [])));

  return new Map(
    written.flatMap((text) => {
      const named = byName.get(normalizeName(text)) ?? [];
      const id = byEmail.get(text.toLowerCase()) ?? (named.length === 1 ? named[0]?.id : undefined);
      return id ? [[text, id] as const] : [];
    }),
  );
}

function keyOf({ groupId, personId }: Pick<Member, "groupId" | "personId">): string {
  return `${groupId}:${personId}`;
}

async function join(
  db: SystemDb,
  { joined, today }: { joined: readonly Member[]; today: Date },
): Promise<void> {
  if (joined.length > 0) {
    await db
      .insert(tables.teamsGroupPeople)
      .values(joined.map((member) => ({ ...member, joinedOn: today })))
      .onConflictDoNothing();
  }
}

export async function addToTeams(
  db: SystemDb,
  { people, today }: { people: readonly InTeams[]; today: Date },
): Promise<{ groups: string[]; joined: Member[] }> {
  const { idOf, made } = await findTeams(db, [...new Set(people.flatMap(({ teams }) => teams))]);

  const members = people.flatMap(({ id: personId, teams }) =>
    teams.flatMap((team): Member[] => {
      const groupId = idOf.get(normalizeHeader(team));
      return groupId ? [{ groupId, leads: false, personId }] : [];
    }),
  );

  const already = await db.query.teamsGroupPeople.findMany({
    where: { personId: { in: people.map(({ id }) => id) } },
  });

  const had = new Set(already.map((member) => keyOf(member)));
  const joined = members.filter((member) => !had.has(keyOf(member)));

  await join(db, { joined, today });

  return { groups: made, joined };
}

/**
 * Call it after everybody is in, since the lead can be on the last line. Somebody already in the team keeps
 * their place in it, and only starts to lead.
 */
export async function addLeads(
  db: SystemDb,
  {
    people,
    today,
  }: {
    people: readonly {
      leads: readonly { lead: string; team: string }[];
      teams: readonly string[];
    }[];
    today: Date;
  },
): Promise<{ joined: Member[]; promoted: Member[] }> {
  // Of a team somebody took out before adding, nobody leads it either.
  const written = people.flatMap(({ leads, teams }) =>
    leads.filter(({ team }) => teams.includes(team)),
  );

  const leadOf = await findLeads(db, [...new Set(written.map(({ lead }) => lead))]);

  const { idOf } = await findTeams(db, []);

  const wanted = new Map(
    written
      .map(({ lead, team }) => ({
        groupId: idOf.get(normalizeHeader(team)),
        personId: leadOf.get(lead),
      }))
      .flatMap(({ groupId, personId }) =>
        groupId && personId
          ? [[keyOf({ groupId, personId }), { groupId, leads: true, personId }] as const]
          : [],
      ),
  );

  const already = await db.query.teamsGroupPeople.findMany({
    where: { personId: { in: [...wanted.values()].map(({ personId }) => personId) } },
  });

  const had = new Map(already.map((member) => [keyOf(member), member]));
  const joined = [...wanted.values()].filter((member) => !had.has(keyOf(member)));

  const promoted = [...wanted.values()].filter((member) => had.get(keyOf(member))?.leads === false);

  await join(db, { joined, today });

  await setLeads(db, { leads: true, members: promoted });
  return { joined, promoted };
}

export async function setLeads(
  db: SystemDb,
  { leads, members }: { leads: boolean; members: readonly Member[] },
): Promise<void> {
  await inTurn([...Map.groupBy(members, ({ groupId }) => groupId)], ([groupId, together]) =>
    db
      .update(tables.teamsGroupPeople)
      .set({ leads })
      .where(
        matching.teamsGroupPeople({
          groupId,
          personId: { in: together.map(({ personId }) => personId) },
        }),
      ),
  );
}

/** Only when they were in just one: whoever a list puts in another team left that one. */
export async function moveTo(
  db: SystemDb,
  { joined, people }: { joined: readonly Member[]; people: readonly string[] },
): Promise<Member[]> {
  const members = await db.query.teamsGroupPeople.findMany({
    where: { personId: { in: [...people] } },
  });

  const isNew = new Set(joined.map((member) => keyOf(member)));

  const before = members.filter((member) => !isNew.has(keyOf(member)));

  const left = [...Map.groupBy(before, ({ personId }) => personId).values()]
    .filter((own) => own.length === 1)
    .flat()
    .filter(({ personId }) => joined.some((member) => member.personId === personId))
    .map(({ groupId, leads, personId }) => ({ groupId, leads, personId }));

  await inTurn(left, ({ groupId, personId }) =>
    db.delete(tables.teamsGroupPeople).where(matching.teamsGroupPeople({ groupId, personId })),
  );

  return left;
}
