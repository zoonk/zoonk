import "server-only";
import { type TeamsPerson, type TransactionClient, eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { inTurn } from "../../../_utils/in-turn";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { giveAndTell } from "../../giving/give-and-tell";
import { readToday } from "../../people/_utils/read-today";
import { bringBack, endStays, openStays } from "../../people/stays";
import { NO_INVITATION } from "../tokens";
import { inviteNewEmails } from "./invite-new-email";
import { type Made, type Member, personFieldsSchema } from "./list-contract";
import { setLeads } from "./list-teams";

type Lot = {
  made: Made;
  now: Date;
  organizationId: string;
  /** When the list was agreed to. What somebody decided about one person since then stays. */
  since: Date;
};

async function leaveTeams(db: SystemDb, joined: readonly Member[]): Promise<void> {
  await Promise.all(
    [...Map.groupBy(joined, ({ groupId }) => groupId)].map(([groupId, members]) =>
      db
        .delete(tables.teamsGroupPeople)
        .where(
          matching.teamsGroupPeople({
            groupId,
            personId: { in: members.map(({ personId }) => personId) },
          }),
        ),
    ),
  );
}

/** A month that's over and not billed yet: whoever was there is on it, so their record has to stay until then. */
async function hasMonthToBill(
  tx: TransactionClient,
  { now, organizationId }: Pick<Lot, "now" | "organizationId">,
): Promise<boolean> {
  const plan = await findLivePlan(tx, { now, organizationId, product: "teams" });

  const count = await tx.$count(
    tables.brandPeriods,
    matching.brandPeriods({
      billedAt: { isNull: true },
      organizationId,
      ...(plan && {
        NOT: { startsAt: { eq: getPlanMonth(plan, now).startsAt }, subscriptionId: plan.id },
      }),
    }),
  );

  return count > 0;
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

  const isOwed = await hasMonthToBill(tx, { now, organizationId });

  const kept = await db.query.teamsProofs.findMany({
    columns: { personId: true },
    where: { personId: { in: [...lot] } },
  });

  await db
    .delete(tables.teamsPeople)
    .where(
      matching.teamsPeople({
        id: { in: [...lot], notIn: kept.flatMap(({ personId }) => (personId ? [personId] : [])) },
        userId: { isNull: true },
        works: false,
        ...(isOwed && { NOT: { stays: true } }),
      }),
    );

  return {
    ...made,
    added: made.added.filter((id) => !gone.has(id)),
    joined: made.joined.filter(({ personId }) => !gone.has(personId)),
  };
}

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

/** What the list wrote and nobody wrote over since. */
async function keepDecided(db: SystemDb, lot: readonly Changed[]): Promise<Changed[]> {
  const people = await db.query.teamsPeople.findMany({
    where: { id: { in: lot.map(({ id }) => id) } },
  });

  const byId = new Map(people.map((person) => [person.id, factsOf(person)]));

  return lot.map(({ after, before, ...one }) => {
    const saved = byId.get(one.id);

    const isTheirs = (key: string) =>
      Reflect.get(after, key) === (saved && Reflect.get(saved, key));

    return {
      ...one,
      after,
      before: personFieldsSchema.parse(
        Object.fromEntries(Object.entries(before).filter(([key]) => isTheirs(key))),
      ),
    };
  });
}

/**
 * Whoever came in by an email this takes back leaves with what they did, and the person it was for is there again
 * as they were. It answers who each of them is now.
 */
async function splitWhoCame(
  tx: TransactionClient,
  { lot, now, organizationId }: Pick<Lot, "now" | "organizationId"> & { lot: readonly Changed[] },
): Promise<Map<string, string>> {
  const db = systemDb(tx, organizationId);

  const came = await db.query.teamsPeople.findMany({
    where: {
      id: {
        in: lot.flatMap(({ before, hadCome, id }) => (!hadCome && "email" in before ? [id] : [])),
      },
      leftOn: { isNull: true },
      userId: { isNotNull: true },
    },
    with: { groups: true },
  });

  if (came.length === 0) {
    return new Map();
  }

  const ended = await endStays(tx, { now, organizationId, personIds: came.map(({ id }) => id) });

  // One of them owns it by now, and nobody else does, so they stay who they are.
  if (ended === "lastOwner") {
    return new Map();
  }

  const back = await db
    .insert(tables.teamsPeople)
    .values(
      came.map((person) => {
        const { firstDay = person.firstDay && toIsoDay(person.firstDay), ...before } =
          lot.find(({ id }) => id === person.id)?.before ?? {};

        return {
          approvedAt: person.approvedAt,
          awayFrom: person.awayFrom,
          awayUntil: person.awayUntil,
          buddyId: person.buddyId,
          buddyUntil: person.buddyUntil,
          importId: person.importId,
          language: person.language,
          leavesOn: person.leavesOn,
          name: person.name,
          number: person.number,
          place: person.place,
          timeZone: person.timeZone,
          ...before,
          firstDay: firstDay ? new Date(firstDay) : null,
        };
      }),
    )
    .returning();

  const rows = back.flatMap(({ id: personId }, index) =>
    (came[index]?.groups ?? []).map(({ groupId, joinedOn }) => ({ groupId, joinedOn, personId })),
  );

  if (rows.length > 0) {
    await db.insert(tables.teamsGroupPeople).values(rows);
  }

  await openStays(tx, { now, organizationId, personIds: back.map(({ id }) => id) });
  return new Map(came.map(({ id }, index) => [id, back[index]?.id ?? id]));
}

async function restorePeople(
  tx: TransactionClient,
  { lot: listed, made, now, organizationId }: Lot & { lot: readonly Changed[] },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const lot = await keepDecided(db, listed);
  const split = await splitWhoCame(tx, { lot, now, organizationId });

  await Promise.all(
    lot
      .filter(({ before, id }) => !split.has(id) && Object.keys(before).length > 0)
      .map(({ before: { firstDay, ...before }, id }) =>
        db
          .update(tables.teamsPeople)
          .set({
            ...before,
            ...("email" in before && NO_INVITATION),
            ...(firstDay !== undefined && { firstDay: firstDay ? new Date(firstDay) : null }),
          })
          .where(eq(tables.teamsPeople.id, id)),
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

  const rows = made.left
    .filter((member) => isBack(member))
    .map((member) => ({ ...member, joinedOn: today }));

  if (rows.length > 0) {
    await db.insert(tables.teamsGroupPeople).values(rows).onConflictDoNothing();
  }

  await giveAndTell(tx, { now, organizationId, personIds });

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
  const back = made.ended.slice(0, size);

  if (back.length > 0) {
    await bringEndedBack(tx, { ...given, lot: back });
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

  await db
    .delete(tables.teamsGroups)
    .where(matching.teamsGroups({ id: { in: [...made.groups] }, people: false, targets: false }));

  return { ...next, state: "undone" };
}
