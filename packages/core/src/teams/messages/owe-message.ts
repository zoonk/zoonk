import "server-only";
import { type TransactionClient, asc, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { ROWS_A_WRITE, inTurn } from "../../_utils/in-turn";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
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
  { about, after, kind }: { about?: string; after: Date; kind: string },
): Date | null {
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
  /** Such as a work's id. The same thing is written about once a day. */
  about: string;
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
    const moment = getMessageMoment(person, { about, after: notBefore, kind }) ?? notBefore;
    const { timeZone } = readClock(person);

    return {
      about,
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
