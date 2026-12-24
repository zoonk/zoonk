import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb, systemDb } from "../../access/system-db";
import { giveAndTell } from "../../giving/give-and-tell";
import { readToday } from "../../people/_utils/read-today";
import { endStays, openStays } from "../../people/stays";
import { type PersonChange, type PlannedPerson } from "../list/plan-list";
import { NO_INVITATION } from "../tokens";
import { inviteNewEmails } from "./invite-new-email";
import { toDay } from "./known-people";
import { type Agreed, type Made, personFieldsSchema } from "./list-contract";
import { addLeads, addToTeams, moveTo } from "./list-teams";

type Lot = { agreed: Agreed; listId: string; made: Made; now: Date; organizationId: string };

type Ids = { email?: string | null; number?: string | null };

/** Somebody may have joined with an email or a number since the list was agreed to, and it's theirs now. */
async function findTaken(db: SystemDb, people: readonly Ids[]) {
  const emails = people.flatMap(({ email }) => (email ? [email] : []));
  const numbers = people.flatMap(({ number }) => (number ? [number] : []));

  const others = await db.teamsPerson.findMany({
    select: { email: true, id: true, number: true },
    where: { OR: [{ email: { in: emails } }, { number: { in: numbers } }], leftOn: null },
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

  const people = await db.teamsPerson.createManyAndReturn({
    data: lot.map(({ email, firstDay, language, name, number, place }) => ({
      approvedAt: now,
      email: isTaken("email", email) ? null : email,
      firstDay: firstDay ? new Date(firstDay) : null,
      importId: listId,
      language,
      name,
      number: isTaken("number", number) ? null : number,
      place,
    })),
  });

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

function pickKeys(from: object, keys: readonly string[]) {
  return Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key)));
}

async function saveChanges(db: SystemDb, lot: readonly PersonChange[]): Promise<Made["changed"]> {
  const before = await db.teamsPerson.findMany({
    where: { id: { in: lot.map(({ id }) => id) }, leftOn: null },
  });

  const byId = new Map(before.map((person) => [person.id, person]));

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
          // They may have come in since, and sign in with the one they have.
          !(byId.get(id)?.userId && byId.get(id)?.email) && { email }),
        ...(number && !isTaken("number", number, id) && { number }),
      },
      id,
    }))
    .filter(({ after, id }) => Object.keys(after).length > 0 && byId.has(id));

  await Promise.all(
    withFacts.map(({ after: { firstDay, ...after }, id }) =>
      db.teamsPerson.updateMany({
        data: {
          ...after,
          ...("email" in after && NO_INVITATION),
          ...(firstDay && { firstDay: new Date(firstDay) }),
        },
        where: { id },
      }),
    ),
  );

  return withFacts.flatMap(({ after, id }) => {
    const person = byId.get(id);

    return person
      ? [
          {
            before: personFieldsSchema.parse(
              pickKeys({ ...person, firstDay: toDay(person.firstDay) }, Object.keys(after)),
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
  { listId, lot, made, now, organizationId }: Lot & { lot: readonly PersonChange[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const { today } = await readToday(db, now);
  const changed = await saveChanges(db, lot);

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
    changedCount: made.changedCount + lot.length,
    groups: [...made.groups, ...teams.groups],
    joined: [...made.joined, ...teams.joined],
    left: [...made.left, ...left],
  };
}

async function takeOut(
  tx: TransactionClient,
  { lot, made, now, organizationId }: Lot & { lot: readonly string[] },
): Promise<Made> {
  const gone = await endStays(tx, { now, organizationId, personIds: lot });

  return {
    ...made,
    // Whoever runs or owns it is never among the missing, so an owner always stays.
    ended: [...made.ended, ...(gone === "lastOwner" ? [] : gone)],
    leftCount: made.leftCount + lot.length,
  };
}

/** Does the next part of what was agreed: who's new, who changed, who left, and then who leads whom. */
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
