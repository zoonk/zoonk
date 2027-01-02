import "server-only";
import { type TeamsPerson, type TransactionClient, eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { inTurn } from "../../../_utils/in-turn";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { readToday } from "../../people/_utils/read-today";
import { bringBack } from "../../people/stays";
import { giveMissingToAll } from "../../work/give-missing";
import { findTaken } from "./find-taken";
import { inviteNewEmails } from "./invite-new-email";
import { leaveTeams } from "./leave-teams";
import { type Made, type Member, personFieldsSchema } from "./list-contract";
import { setLeads } from "./list-teams";
import { removePeople } from "./remove-people";
import { savePeople } from "./save-people";

type Lot = {
  made: Made;
  now: Date;
  organizationId: string;
  /** When the list was agreed to. What somebody decided about one person since then stays. */
  since: Date;
};

type Changed = Made["changed"][number];
type Ended = Made["ended"][number];

/**
 * Whoever the list took out is back with what they were there and the last day somebody had set, unless that passed
 * meanwhile, or somebody brought them back or took them out by hand.
 */
async function bringEndedBack(
  tx: TransactionClient,
  { lot, now, organizationId, since }: Omit<Lot, "made"> & { lot: readonly Ended[] },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  const [{ today }, decided] = await Promise.all([
    readToday(db, now),
    db.query.teamsHistories.findMany({
      columns: { aboutId: true },
      where: {
        aboutId: { in: lot.map(({ id }) => id) },
        createdAt: { gt: since },
        what: { in: ["bringBackPerson", "takeOutPerson"] },
      },
    }),
  ]);

  const isDecided = new Set(decided.map(({ aboutId }) => aboutId));

  const theirs = lot.filter(
    ({ id, leavesOn }) => !isDecided.has(id) && !(leavesOn && new Date(leavesOn) < today),
  );

  await inTurn(theirs, async ({ id, leavesOn, role }) => {
    const back = await bringBack(tx, { now, organizationId, personId: id });

    if (back !== "closed" && back !== "notFound" && back !== "taken") {
      await db
        .update(tables.teamsPeople)
        .set({ leavesOn: leavesOn ? new Date(leavesOn) : null, role })
        .where(eq(tables.teamsPeople.id, id));
    }
  });
}

const factsOf = ({ firstDay, ...person }: TeamsPerson) => ({
  ...person,
  firstDay: firstDay && toIsoDay(firstDay),
});

/** What the list wrote and nobody wrote over since, less an email or a number that somebody else has by now. */
async function keepDecided(db: SystemDb, lot: readonly Changed[]): Promise<Changed[]> {
  const [isTaken, people] = await Promise.all([
    findTaken(
      db,
      lot.map(({ before }) => before),
    ),
    db.query.teamsPeople.findMany({ where: { id: { in: lot.map(({ id }) => id) } } }),
  ]);

  const byId = new Map(people.map((person) => [person.id, factsOf(person)]));

  return lot.map(({ after, before, ...one }) => {
    const saved = byId.get(one.id);

    // The email somebody logged in with stays theirs.
    const isTheirs = (key: string) =>
      !(key === "email" && saved?.userId) &&
      Reflect.get(after, key) === (saved && Reflect.get(saved, key));

    return {
      ...one,
      after,
      before: personFieldsSchema.parse(
        Object.fromEntries(
          Object.entries(before).filter(
            ([key, value]) =>
              isTheirs(key) &&
              !((key === "email" || key === "number") && isTaken(key, value, one.id)),
          ),
        ),
      ),
    };
  });
}

async function restorePeople(
  tx: TransactionClient,
  { lot: listed, made, organizationId }: Lot & { lot: readonly Changed[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const lot = await keepDecided(db, listed);

  await savePeople(
    db,
    lot.map(({ before, id }) => ({ fields: before, id })),
  );

  await inviteNewEmails(tx, {
    about: "email",
    organizationId,
    personIds: lot.flatMap(({ before, id }) => ("email" in before ? [id] : [])),
  });

  return { ...made, changed: made.changed.slice(0, -lot.length) };
}

async function restoreTeams(
  tx: TransactionClient,
  { made, now, organizationId, personIds }: Lot & { personIds: readonly string[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const { today } = await readToday(db, now);
  const back = new Set(personIds);
  const isBack = ({ personId }: Member) => back.has(personId);

  await leaveTeams(
    db,
    made.joined.filter((member) => isBack(member)),
  );

  // Whoever never came in may be gone since, with another list that brought them.
  const there = await db.query.teamsPeople.findMany({
    columns: { id: true },
    where: { id: { in: [...personIds] } },
  });

  const isThere = new Set(there.map(({ id }) => id));

  const rows = made.left
    .filter((member) => isBack(member) && isThere.has(member.personId))
    .map((member) => ({ ...member, joinedOn: today }));

  if (rows.length > 0) {
    await db.insert(tables.teamsGroupPeople).values(rows).onConflictDoNothing();
  }

  await giveMissingToAll(tx, { now, organizationId, personIds });

  return {
    ...made,
    joined: made.joined.filter((member) => !isBack(member)),
    left: made.left.filter((member) => !isBack(member)),
  };
}

export async function undoLot(
  tx: TransactionClient,
  { size, ...given }: Lot & { size: number },
): Promise<Made> {
  const { made, organizationId } = given;
  const db = systemDb(tx, organizationId);
  const back = made.ended.slice(0, size);

  if (back.length > 0) {
    await bringEndedBack(tx, { ...given, lot: back });
    return { ...made, ended: made.ended.slice(size) };
  }

  // The last first: an email one of them took can be what another had before.
  const changed = made.changed.slice(-size);

  if (changed.length > 0) {
    return restorePeople(tx, { ...given, lot: changed });
  }

  const added = made.added.slice(0, size);

  if (added.length > 0) {
    return removePeople(tx, { ...given, lot: added });
  }

  const moved = [...new Set([...made.joined, ...made.left].map(({ personId }) => personId))].slice(
    0,
    size,
  );

  const next = await restoreTeams(tx, { ...given, personIds: moved });

  if (next.joined.length + next.left.length > 0) {
    return next;
  }

  await setLeads(db, { leads: false, members: made.promoted });

  await db
    .delete(tables.teamsGroups)
    .where(matching.teamsGroups({ id: { in: [...made.groups] }, people: false, targets: false }));

  return { ...next, state: "undone" };
}
