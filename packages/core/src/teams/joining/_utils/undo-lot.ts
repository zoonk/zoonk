import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { type SystemDb, systemDb } from "../../access/system-db";
import { endStays, openStays } from "../../people/stays";
import { NO_INVITATION } from "../tokens";
import { inviteNewEmails } from "./invite-new-email";
import { toDay } from "./known-people";
import { type Made } from "./list-contract";
import { setLeads } from "./list-teams";

type Lot = { made: Made; now: Date; organizationId: string };

/** Whoever came in keeps their record as somebody who left, and whoever never did leaves none. */
async function removePeople(
  tx: TransactionClient,
  { lot, made, now, organizationId }: Lot & { lot: readonly string[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  await endStays(tx, { now, organizationId, personIds: lot });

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

  const gone = new Set(lot);
  return { ...made, added: made.added.filter((id) => !gone.has(id)) };
}

type Changed = Made["changed"][number];

/**
 * Whoever came in by an email this takes back leaves with what they did, and the person it was for is there again
 * as they were.
 */
async function splitWhoCame(
  tx: TransactionClient,
  { lot, now, organizationId }: Omit<Lot, "made"> & { lot: readonly Changed[] },
): Promise<Set<string>> {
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
    return new Set();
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
  return new Set(came.map(({ id }) => id));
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

  return { ...made, changed: made.changed.slice(lot.length) };
}

async function restoreTeams(db: SystemDb, { made, now }: Omit<Lot, "organizationId">) {
  const { groups, joined, left, promoted } = made;
  const byGroup = Map.groupBy(joined, ({ groupId }) => groupId);

  await Promise.all(
    [...byGroup].map(([groupId, members]) =>
      db.teamsGroupPerson.deleteMany({
        where: { groupId, personId: { in: members.map(({ personId }) => personId) } },
      }),
    ),
  );

  await setLeads(db, { leads: false, members: promoted });

  await db.teamsGroupPerson.createMany({
    data: left.map((member) => ({ ...member, joinedOn: toUTCMidnight(now) })),
    skipDuplicates: true,
  });

  await db.teamsGroup.deleteMany({
    where: { id: { in: groups }, people: { none: {} }, targets: { none: {} } },
  });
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

  await restoreTeams(systemDb(tx, organizationId), { made, now });
  return { ...made, state: "undone" };
}
