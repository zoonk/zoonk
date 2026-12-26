import "server-only";
import { type TeamsPerson, type TransactionClient, eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { pickKeys } from "@zoonk/utils/records";
import { type SystemDb, systemDb } from "../../access/system-db";
import { giveAndTell } from "../../giving/give-and-tell";
import { readToday } from "../../people/_utils/read-today";
import { endStays, openStays } from "../../people/stays";
import { type PersonChange, type PlannedPerson } from "../list/find-change";
import { NO_INVITATION } from "../tokens";
import { inviteNewEmails } from "./invite-new-email";
import { type Agreed, type Made, personFieldsSchema } from "./list-contract";
import { addLeads, addToTeams, moveTo } from "./list-teams";

type Lot = { agreed: Agreed; listId: string; made: Made; now: Date; organizationId: string };

type Ids = { email?: string | null; number?: string | null };

/** Somebody may have joined with an email or a number since the list was agreed to, and it's theirs now. */
async function findTaken(db: SystemDb, people: readonly Ids[]) {
  const emails = people.flatMap(({ email }) => (email ? [email] : []));
  const numbers = people.flatMap(({ number }) => (number ? [number] : []));

  const others = await db.query.teamsPeople.findMany({
    columns: { email: true, id: true, number: true },
    where: {
      OR: [{ email: { in: [...emails] } }, { number: { in: [...numbers] } }],
      leftOn: { isNull: true },
    },
  });

  return (key: "email" | "number", value: string | null | undefined, id?: string) =>
    Boolean(value) && others.some((other) => other[key] === value && other.id !== id);
}

async function addPeople(
  tx: TransactionClient,
  { listId, lot, made, now, organizationId }: Lot & { lot: readonly PlannedPerson[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);

  const [isTaken, { today }] = await Promise.all([findTaken(db, lot), readToday(db, now)]);

  const rows = lot.map(({ email, firstDay, language, name, number, place }) => ({
    approvedAt: now,
    email: isTaken("email", email) ? null : email,
    firstDay: firstDay ? new Date(firstDay) : null,
    importId: listId,
    language,
    name,
    number: isTaken("number", number) ? null : number,
    place,
  }));

  const people =
    rows.length === 0 ? [] : await db.insert(tables.teamsPeople).values(rows).returning();

  const ids = people.map(({ id }) => id);

  // In their teams first, so what a team was given reaches them as they come in.
  const teams = await addToTeams(db, {
    people: ids.map((id, index) => ({ id, teams: lot[index]?.teams ?? [] })),
    today,
  });

  await openStays(tx, { now, organizationId, personIds: ids });

  return {
    ...made,
    added: [...made.added, ...ids],
    groups: [...made.groups, ...teams.groups],
    joined: [...made.joined, ...teams.joined],
  };
}

async function saveChanges(
  db: SystemDb,
  { byId, lot }: { byId: ReadonlyMap<string, TeamsPerson>; lot: readonly PersonChange[] },
): Promise<Made["changed"]> {
  const isTaken = await findTaken(
    db,
    lot.map(({ after }) => after),
  );

  const withFacts = lot
    .map(({ after: { email, number, ...after }, id }) => ({
      after: {
        ...after,
        ...(email &&
          !isTaken("email", email, id) &&
          !(byId.get(id)?.userId && byId.get(id)?.email) && { email }),
        ...(number && !isTaken("number", number, id) && { number }),
      },
      id,
    }))
    .filter(({ after }) => Object.keys(after).length > 0);

  await Promise.all(
    withFacts.map(({ after: { firstDay, ...after }, id }) =>
      db
        .update(tables.teamsPeople)
        .set({
          ...after,
          ...("email" in after && NO_INVITATION),
          ...(firstDay && { firstDay: new Date(firstDay) }),
        })
        .where(eq(tables.teamsPeople.id, id)),
    ),
  );

  return withFacts.flatMap(({ after, id }) => {
    const person = byId.get(id);

    return person
      ? [
          {
            after,
            before: personFieldsSchema.parse(
              pickKeys(
                { ...person, firstDay: person.firstDay && toIsoDay(person.firstDay) },
                Object.keys(after),
              ),
            ),
            hadCome: person.userId !== null,
            id,
          },
        ]
      : [];
  });
}

async function changePeople(
  tx: TransactionClient,
  { listId, lot: agreed, made, now, organizationId }: Lot & { lot: readonly PersonChange[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);

  const [{ today }, people] = await Promise.all([
    readToday(db, now),
    db.query.teamsPeople.findMany({
      where: { id: { in: agreed.map(({ id }) => id) }, leftOn: { isNull: true } },
    }),
  ]);

  // Somebody may have left since the list was agreed to, or be gone with another list that's undone.
  const byId = new Map(people.map((person) => [person.id, person]));
  const lot = agreed.filter(({ id }) => byId.has(id));
  const changed = await saveChanges(db, { byId, lot });

  await inviteNewEmails(tx, {
    about: `email:${listId}`,
    organizationId,
    personIds: changed.flatMap(({ before, id }) => ("email" in before ? [id] : [])),
  });

  const teams = await addToTeams(db, {
    people: lot.map(({ id, teams: listed }) => ({ id, teams: listed })),
    today,
  });

  const left = await moveTo(db, {
    joined: teams.joined,
    people: lot.filter(({ teams: listed }) => listed.length === 1).map(({ id }) => id),
  });

  await giveAndTell(tx, { now, organizationId, personIds: lot.map(({ id }) => id) });

  return {
    ...made,
    changed: [...made.changed, ...changed],
    changedCount: made.changedCount + agreed.length,
    groups: [...made.groups, ...teams.groups],
    joined: [...made.joined, ...teams.joined],
    left: [...made.left, ...left],
  };
}

async function takeOut(
  tx: TransactionClient,
  { lot, made, now, organizationId }: Lot & { lot: readonly string[] },
): Promise<Made> {
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true, leavesOn: true, role: true },
    // Whoever runs or owns it since the list was agreed to isn't among the missing anymore.
    where: { id: { in: [...lot] }, leftOn: { isNull: true }, role: { in: ["learns", "writes"] } },
  });

  await endStays(tx, { now, organizationId, personIds: people.map(({ id }) => id) });

  return {
    ...made,
    ended: [
      ...made.ended,
      ...people.map(({ id, leavesOn, role }) => ({
        id,
        leavesOn: leavesOn && toIsoDay(leavesOn),
        role: role === "writes" ? role : ("learns" as const),
      })),
    ],
    leftCount: made.leftCount + lot.length,
  };
}

export async function addLot(
  tx: TransactionClient,
  { size, ...given }: Lot & { size: number },
): Promise<Made> {
  const { agreed, made, now, organizationId } = given;
  const next = agreed.add.slice(made.added.length, made.added.length + size);

  if (next.length > 0) {
    return addPeople(tx, { ...given, lot: next });
  }

  const change = agreed.change.slice(made.changedCount, made.changedCount + size);

  if (change.length > 0) {
    return changePeople(tx, { ...given, lot: change });
  }

  const leave = agreed.leave.slice(made.leftCount, made.leftCount + size);

  if (leave.length > 0) {
    return takeOut(tx, { ...given, lot: leave });
  }

  const db = systemDb(tx, organizationId);
  const { today } = await readToday(db, now);
  const leads = await addLeads(db, { people: agreed.add, today });

  await giveAndTell(tx, {
    now,
    organizationId,
    personIds: leads.joined.map(({ personId }) => personId),
  });

  return {
    ...made,
    joined: [...made.joined, ...leads.joined],
    promoted: leads.promoted,
    state: "added",
  };
}
