import "server-only";
import { type Filter, foundRow, matching, sql, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName } from "../day/shown-name";
import { readPersonName } from "../imports/read-person-name";
import { stopKeys } from "../keys/live-keys";
import { toSchoolSearch } from "../official-schools/official-school";
import { LEADER_ROLES, listLeaders } from "../roles/leaders";
import { canSomeoneGiveRoles, liveRole } from "../roles/role-rules";
import { findSchoolPlace } from "../schools/school-place";
import { type Invited, makeInvitations } from "./make-invitations";

const MAX_NAME = 120;

/** Who runs a place, as whoever invites them types it. */
export const leaderSchema = z.strictObject({
  /** Without one, their code is printed. */
  email: z.email().max(MAX_NAME).toLowerCase().nullable(),
  name: z.string().trim().min(1).max(MAX_NAME),
});

type Leader = z.output<typeof leaderSchema>;

type Person = Awaited<ReturnType<typeof listLeaders>>[number];
type NewPerson = { db: SchoolsDb; kind: keyof typeof LEADER_ROLES; language: string; name: string };

/** Somebody new, with the one role and nothing else. */
async function addLeader({ db: client, kind, language, name }: NewPerson) {
  const read = readPersonName({ language, text: name }) ?? {
    calledName: null,
    familyName: null,
    givenName: name,
  };

  const person = foundRow(
    await client
      .insert(tables.schoolPeople)
      .values({ ...read, searchName: toSchoolSearch(read.givenName, read.familyName) })
      .returning(),
  );

  const role = foundRow(
    await client
      .insert(tables.schoolRoles)
      .values({ personId: person.id, reach: kind, role: LEADER_ROLES[kind] })
      .returning(),
  );

  return { id: person.id, name: getFullName(person), roleIds: [role.id] };
}

/**
 * The address we were given last is the only one their school keeps, or none for a printed code. Says whether
 * it changed: a code is only for whom it went to, so another address, or paper, gets another.
 */
async function keepEmail({
  db: client,
  email,
  personId,
}: {
  db: SchoolsDb;
  email: string | null;
  personId: string;
}): Promise<boolean> {
  const own = { channel: "email", personId } satisfies Filter<"contacts">;

  const live = await client.query.contacts.findMany({
    columns: { address: true },
    where: { ...own, stoppedAt: { isNull: true } },
  });

  if (live.length <= 1 && (live[0]?.address ?? null) === email) {
    return false;
  }

  await client
    .update(tables.contacts)
    .set({ stoppedAt: new Date() })
    .where(matching.contacts({ ...own, stoppedAt: { isNull: true } }));

  if (email) {
    await client
      .insert(tables.contacts)
      .values({ ...own, address: email })
      .onConflictDoNothing();

    // One they had before comes back.
    await client
      .update(tables.contacts)
      .set({ stoppedAt: null })
      .where(matching.contacts({ ...own, address: email }));
  }

  return true;
}

/** Whoever we invited before somebody else: their code opens nothing, and they run nothing. */
async function takeBack({
  db: client,
  now,
  people,
}: {
  db: SchoolsDb;
  now: Date;
  people: readonly Person[];
}): Promise<void> {
  for (const { id } of people) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await stopKeys({ db: client, kind: "invitation", now, owner: { personId: id } });
  }

  await client
    .update(tables.schoolRoles)
    .set({ endsAt: now })
    .where(
      matching.schoolRoles({
        ...liveRole(now),
        id: { in: people.flatMap(({ roles }) => roles.map(({ id }) => id)) },
      }),
    );
}

/** Somebody signed in runs this place already, or could say who does. */
async function isRun({
  db: client,
  now,
  people,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  people: readonly Person[];
  school: SchoolFacts;
}): Promise<boolean> {
  return (
    people.some(({ logins }) => logins.length > 0) ||
    (await canSomeoneGiveRoles({ db: client, now, school }))
  );
}

/** The same person when we invite them again. */
function findKnown(people: readonly Person[], name: string) {
  const known = people.find(
    (person) => normalizeString(getFullName(person)) === normalizeString(name),
  );

  return (
    known && { id: known.id, name: getFullName(known), roleIds: known.roles.map(({ id }) => id) }
  );
}

export type GivenLeader = {
  invitation: Invited;
  /** What the place writes in, since they may have no account yet. */
  language: string;
  personId: string;
  role: string;
  status: "ready";
};

/**
 * The first role of whoever runs a place, and the invitation that opens it: the same kind a school makes for its own
 * staff. Asked again, it's the same code, and another person or address takes the place of the one before. Nothing
 * where somebody runs it already: they invite the rest, and nobody outside adds a way in.
 */
export async function giveLeader({
  db: client,
  leader: { email, name },
  now,
  school,
}: {
  db: SchoolsDb;
  leader: Leader;
  now: Date;
  school: SchoolFacts;
}): Promise<GivenLeader | { status: "isRun" }> {
  if (school.kind === "solo") {
    return { status: "isRun" };
  }

  // Two who invite at once take turns here, so one school doesn't get two of the same person.
  await client.execute(sql`SELECT 1 FROM schools WHERE id = ${school.id}::uuid FOR NO KEY UPDATE`);

  const people = await listLeaders(client, [school.id]);

  if (await isRun({ db: client, now, people, school })) {
    return { status: "isRun" };
  }

  const [language = "en"] = findSchoolPlace(school).languages;
  const added = { db: client, kind: school.kind, language, name };
  const person = findKnown(people, name) ?? (await addLeader(added));

  await takeBack({ db: client, now, people: people.filter(({ id }) => id !== person.id) });
  const isNew = await keepEmail({ db: client, email, personId: person.id });
  const [invitation] = await makeInvitations({ db: client, isNew, now, people: [person] });

  if (!invitation) {
    throw new Error(`No invitation was made for who runs ${school.id}`);
  }

  return {
    invitation,
    language,
    personId: person.id,
    role: LEADER_ROLES[school.kind],
    status: "ready",
  };
}
