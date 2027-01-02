import "server-only";
import { type Filter, type TransactionClient, asc, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { ROWS_A_WRITE, inTurn } from "../../_utils/in-turn";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { type TeamsMessageKind } from "./message-facts";
import { getWorkingMoment, pickWorkingHours } from "./working-hours";

type Clock = {
  awayFrom: Date | null;
  awayUntil: Date | null;
  company: { timeZone: string; workingHours: unknown };
  groups: { group: { workingHours: unknown } }[];
  timeZone: string | null;
};

export const CLOCK = {
  with: {
    company: { columns: { closedAt: true, timeZone: true, workingHours: true } },
    groups: {
      columns: {},
      orderBy: (row: Pick<typeof tables.teamsGroupPeople, "groupId" | "joinedOn">) => [
        asc(row.joinedOn),
        asc(row.groupId),
      ],
      with: { group: { columns: { workingHours: true } } },
    },
  },
} as const;

export function readClock({ company, groups, timeZone }: Omit<Clock, "awayFrom" | "awayUntil">) {
  return {
    hours: pickWorkingHours([
      ...groups.map(({ group }) => group.workingHours),
      company.workingHours,
    ]),
    timeZone: timeZone ?? company.timeZone,
  };
}

/** Somebody is stopped until it comes: at the door, just let in, or waiting for the owner to pay. */
const AT_ANY_HOUR: ReadonlySet<string> = new Set<TeamsMessageKind>([
  "approved",
  "asked",
  "askedToPay",
]);

/** What a yes is about when it's their first day that let them in, before anybody works. */
export const FIRST_DAY_CAME = "firstDay";

export function getMessageMoment(
  person: Clock,
  {
    about,
    after,
    atAnyHour = false,
    kind,
  }: { about?: string; after: Date; atAnyHour?: boolean; kind: string },
): Date | null {
  if (atAnyHour) {
    return after;
  }

  const { hours, timeZone } = readClock(person);
  const isAwaited = AT_ANY_HOUR.has(kind) && about !== FIRST_DAY_CAME;
  const moment = isAwaited ? after : getWorkingMoment({ after, hours, timeZone });
  const day = getDateInTimeZone({ date: moment, timeZone });
  const { awayFrom, awayUntil } = person;

  if (!awayFrom || day < awayFrom || (awayUntil && day >= awayUntil)) {
    return moment;
  }

  if (!awayUntil) {
    return null;
  }

  return getWorkingMoment({
    after: getStartOfLocalDay({ localDate: awayUntil, timeZone }),
    hours,
    timeZone,
  });
}

type Owed = {
  /** Such as a work's id, or whichever each person's is. The same thing is written about once a day. */
  about: string | ((personId: string) => string);
  /** Somebody pressed for it to leave now. */
  atAnyHour?: boolean;
  kind: TeamsMessageKind;
  notBefore?: Date;
  words?: string;
};

/**
 * The only way a message leaves. It's owed in the write that caused it, waits for the working hours of the
 * person's own time zone unless its kind can't wait, and is read again when it leaves: who left, is away or has nothing to hear anymore
 * gets nothing. Everybody in `personIds` works at one company.
 */
export async function oweMessages(
  tx: TransactionClient,
  {
    about,
    atAnyHour = false,
    kind,
    notBefore = new Date(),
    personIds,
    words,
  }: Owed & { personIds: readonly string[] },
): Promise<void> {
  const people = await everyCompanyDb(tx).query.teamsPeople.findMany({
    ...CLOCK,
    where: {
      approvedAt: { isNotNull: true },
      id: { in: [...personIds] },
      leftOn: { isNull: true },
    },
  });

  const [first] = people;

  if (!first) {
    return;
  }

  const owed = people.map((person) => {
    const theirs = typeof about === "string" ? about : about(person.id);

    const moment =
      getMessageMoment(person, { about: theirs, after: notBefore, atAnyHour, kind }) ?? notBefore;

    const { timeZone } = readClock(person);

    return {
      about: theirs,
      atAnyHour,
      day: getDateInTimeZone({ date: moment, timeZone }),
      kind,
      notBefore: moment,
      personId: person.id,
      words,
    };
  });

  await inTurn(chunk(owed, ROWS_A_WRITE), (some) =>
    systemDb(tx, first.organizationId)
      .insert(tables.teamsMessages)
      .values(some)
      .onConflictDoNothing(),
  );
}

/** Nobody reads what it says yet, so it can still say more. */
export const WAITS = {
  claimedAt: { isNull: true },
  sentAt: { isNull: true },
} satisfies Filter<"teamsMessages">;

/**
 * One for each person, however much they got, and none while one waits to leave: what it says is read from what nobody
 * told them (`toldAt`) as it leaves. Call it with these people held.
 */
export async function oweGiven(
  tx: TransactionClient,
  {
    now,
    organizationId,
    works,
  }: { now: Date; organizationId: string; works: readonly { id: string; personId: string }[] },
): Promise<void> {
  const workOf = new Map(works.map(({ id, personId }) => [personId, id]));

  const waiting =
    workOf.size === 0
      ? []
      : await systemDb(tx, organizationId).query.teamsMessages.findMany({
          columns: { personId: true },
          where: { ...WAITS, kind: "given", personId: { in: [...workOf.keys()] } },
        });

  const waits = new Set(waiting.map(({ personId }) => personId));

  await oweMessages(tx, {
    about: (personId) => workOf.get(personId) ?? personId,
    kind: "given",
    notBefore: now,
    personIds: [...workOf.keys()].filter((id) => !waits.has(id)),
  });
}

export function oweMessage(
  tx: TransactionClient,
  { personId, ...message }: Owed & { personId: string },
): Promise<void> {
  return oweMessages(tx, { ...message, personIds: [personId] });
}

/** For what somebody waits on: the next run is minutes away. Owed in the same write as the message. */
export function sendSoon(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  return oweFollowUps({
    db: tx,
    followUps: [{ input: { job: "sendMessages", organizationId }, kind: "teams" }],
    userId,
  });
}

function findHeld(tx: TransactionClient, { now, organizationId }: HoursChange) {
  return systemDb(tx, organizationId).query.teamsMessages.findMany({
    orderBy: { id: "asc" },
    where: { notBefore: { gt: now }, sentAt: { isNull: true } },
    with: { person: CLOCK },
  });
}

type HoursChange = { now: Date; organizationId: string };

/**
 * What waits only for the hours leaves by the new ones, so opening up a weekend lets go of what was held until Monday.
 * One that waits for a day, such as an invitation before somebody starts, keeps it. New hours that close again are
 * asked when a message leaves.
 */
export async function changeHours(
  tx: TransactionClient,
  { save, ...change }: HoursChange & { save: () => Promise<unknown> },
): Promise<void> {
  const { now, organizationId } = change;
  const before = await findHeld(tx, change);

  const isHeldByHours = ({ about, createdAt, kind, notBefore, person }: (typeof before)[number]) =>
    getMessageMoment(person, { about, after: createdAt, kind })?.getTime() === notBefore.getTime();

  const heldIds = new Set(before.filter((one) => isHeldByHours(one)).map(({ id }) => id));
  await save();

  if (heldIds.size === 0) {
    return;
  }

  const sooner = (await findHeld(tx, change)).flatMap(({ about, id, kind, notBefore, person }) => {
    const moment = heldIds.has(id) && getMessageMoment(person, { about, after: now, kind });
    return moment && moment < notBefore ? [{ id, moment }] : [];
  });

  await inTurn(Map.groupBy(sooner, ({ moment }) => moment.getTime()).values(), async (together) => {
    const [first] = together;

    await systemDb(tx, organizationId)
      .update(tables.teamsMessages)
      .set({ notBefore: first?.moment })
      .where(matching.teamsMessages({ id: { in: together.map(({ id }) => id) } }));
  });
}
