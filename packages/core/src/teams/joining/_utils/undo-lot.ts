import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb, systemDb } from "../../access/system-db";
import { giveAndTell } from "../../giving/give-and-tell";
import { readToday } from "../../people/_utils/read-today";
import { endStays, openStays } from "../../people/stays";
import { NO_INVITATION } from "../tokens";
import { inviteNewEmails } from "./invite-new-email";
import { toDay } from "./known-people";
import { type Made, type Member } from "./list-contract";
import { setLeads } from "./list-teams";

type Lot = { made: Made; now: Date; organizationId: string };

/** Takes people out of the teams a list put them in. */
async function leaveTeams(db: SystemDb, joined: readonly Member[]): Promise<void> {
  await Promise.all(
    [...Map.groupBy(joined, ({ groupId }) => groupId)].map(([groupId, members]) =>
      db.teamsGroupPerson.deleteMany({
        where: { groupId, personId: { in: members.map(({ personId }) => personId) } },
      }),
    ),
  );
}

/** Whoever came in keeps their record as somebody who left, and whoever never did leaves none. */
async function removePeople(
  tx: TransactionClient,
  { lot, made, now, organizationId }: Lot & { lot: readonly string[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const gone = new Set(lot);
  await endStays(tx, { now, organizationId, personIds: lot });

  await leaveTeams(
    db,
    made.joined.filter(({ personId }) => gone.has(personId)),
  );

  const kept = await db.teamsProof.findMany({
    select: { personId: true },
    where: { personId: { in: [...lot] } },
  });

  await db.teamsPerson.deleteMany({
    where: {
      id: { in: [...lot], notIn: kept.flatMap(({ personId }) => (personId ? [personId] : [])) },
      userId: null,
      works: { none: {} },
    },
  });

  return {
    ...made,
    added: made.added.filter((id) => !gone.has(id)),
    joined: made.joined.filter(({ personId }) => !gone.has(personId)),
  };
}

type Changed = Made["changed"][number];

/**
 * Whoever came in by an email this takes back leaves with what they did, and the person it was for is there again
 * as they were. It answers who each of them is now.
 */
async function splitWhoCame(
  tx: TransactionClient,
  { lot, now, organizationId }: Omit<Lot, "made"> & { lot: readonly Changed[] },
): Promise<Map<string, string>> {
  const db = systemDb(tx, organizationId);

  const came = await db.teamsPerson.findMany({
    include: { groups: true },
    where: {
      id: {
        in: lot.flatMap(({ before, hadCome, id }) => (!hadCome && "email" in before ? [id] : [])),
      },
      leftOn: null,
      userId: { not: null },
    },
  });

  if (came.length === 0) {
    return new Map();
  }

  await endStays(tx, { now, organizationId, personIds: came.map(({ id }) => id) });

  const back = await db.teamsPerson.createManyAndReturn({
    data: came.map((person) => {
      const { firstDay = toDay(person.firstDay), ...before } =
        lot.find(({ id }) => id === person.id)?.before ?? {};

      return {
        approvedAt: person.approvedAt,
        importId: person.importId,
        language: person.language,
        name: person.name,
        number: person.number,
        place: person.place,
        timeZone: person.timeZone,
        ...before,
        firstDay: firstDay ? new Date(firstDay) : null,
      };
    }),
  });

  await db.teamsGroupPerson.createMany({
    data: back.flatMap(({ id: personId }, index) =>
      (came[index]?.groups ?? []).map(({ groupId, joinedOn }) => ({ groupId, joinedOn, personId })),
    ),
  });

  await openStays(tx, { now, organizationId, personIds: back.map(({ id }) => id) });
  return new Map(came.map(({ id }, index) => [id, back[index]?.id ?? id]));
}

async function restorePeople(
  tx: TransactionClient,
  { lot, made, now, organizationId }: Lot & { lot: readonly Changed[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const split = await splitWhoCame(tx, { lot, now, organizationId });

  await Promise.all(
    lot
      .filter(({ id }) => !split.has(id))
      .map(({ before: { firstDay, ...before }, id }) =>
        db.teamsPerson.updateMany({
          data: {
            ...before,
            ...("email" in before && NO_INVITATION),
            ...(firstDay !== undefined && { firstDay: firstDay ? new Date(firstDay) : null }),
          },
          where: { id },
        }),
      ),
  );

  await inviteNewEmails(tx, {
    about: "email",
    organizationId,
    personIds: lot.flatMap(({ before, id }) => ("email" in before && !split.has(id) ? [id] : [])),
  });

  const toWho = (member: Member): Member => ({
    ...member,
    personId: split.get(member.personId) ?? member.personId,
  });

  return {
    ...made,
    changed: made.changed.slice(lot.length),
    joined: made.joined.map((member) => toWho(member)),
    left: made.left.map((member) => toWho(member)),
  };
}

/** Puts the next people back in the teams they were in, and their lists with them. */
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

  await db.teamsGroupPerson.createMany({
    data: made.left
      .filter((member) => isBack(member))
      .map((member) => ({ ...member, joinedOn: today })),
    skipDuplicates: true,
  });

  await giveAndTell(tx, { now, organizationId, personIds });

  return {
    ...made,
    joined: made.joined.filter((member) => !isBack(member)),
    left: made.left.filter((member) => !isBack(member)),
  };
}

/** Undoes the next part of what a list did, the last thing it did first. */
export async function undoLot(
  tx: TransactionClient,
  { size, ...given }: Lot & { size: number },
): Promise<Made> {
  const { made, now, organizationId } = given;
  const back = made.ended.slice(0, size);

  if (back.length > 0) {
    await openStays(tx, { now, organizationId, personIds: back });
    return { ...made, ended: made.ended.slice(size) };
  }

  const changed = made.changed.slice(0, size);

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

  const db = systemDb(tx, organizationId);
  await setLeads(db, { leads: false, members: made.promoted });

  await db.teamsGroup.deleteMany({
    where: { id: { in: made.groups }, people: { none: {} }, targets: { none: {} } },
  });

  return { ...next, state: "undone" };
}
