import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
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

/** What decides when somebody can be written to. */
export const CLOCK = {
  company: { select: { closedAt: true, timeZone: true, workingHours: true } },
  groups: {
    orderBy: [{ joinedOn: "asc" as const }, { groupId: "asc" as const }],
    select: { group: { select: { workingHours: true } } },
  },
};

export function readClock({ company, groups, timeZone }: Omit<Clock, "awayFrom" | "awayUntil">) {
  return {
    hours: pickWorkingHours([
      ...groups.map(({ group }) => group.workingHours),
      company.workingHours,
    ]),
    timeZone: timeZone ?? company.timeZone,
  };
}

/** Null while they're away with no day to come back. */
export function getMessageMoment(person: Clock, after: Date): Date | null {
  const { hours, timeZone } = readClock(person);
  const moment = getWorkingMoment({ after, hours, timeZone });
  const day = getDateInTimeZone({ date: moment, timeZone });
  const { awayFrom, awayUntil } = person;

  if (!awayFrom || day < awayFrom || (awayUntil && day > awayUntil)) {
    return moment;
  }

  if (!awayUntil) {
    return null;
  }

  const back = new Date(awayUntil.getTime() + MS_PER_DAY);

  return getWorkingMoment({
    after: getStartOfLocalDay({ localDate: back, timeZone }),
    hours,
    timeZone,
  });
}

type Owed = {
  /** What it's about, such as a work's id. The same thing is written about once a day. */
  about: string;
  kind: TeamsMessageKind;
  notBefore?: Date;
  /** What somebody wrote themselves, in place of the message's own words. */
  words?: string;
};

/**
 * The only way a message leaves. It's owed in the write that caused it, waits for the working hours of the
 * person's own time zone, and is read again when it leaves: who left, is away or has nothing to hear anymore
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
  const people = await everyCompanyDb(tx).teamsPerson.findMany({
    include: CLOCK,
    where: { approvedAt: { not: null }, id: { in: [...personIds] }, leftOn: null },
  });

  const [first] = people;

  if (!first) {
    return;
  }

  await systemDb(tx, first.organizationId).teamsMessage.createMany({
    data: people.map((person) => {
      const moment = getMessageMoment(person, notBefore) ?? notBefore;
      const { timeZone } = readClock(person);

      return {
        about,
        day: getDateInTimeZone({ date: moment, timeZone }),
        kind,
        notBefore: moment,
        personId: person.id,
        words,
      };
    }),
    skipDuplicates: true,
  });
}

export function oweMessage(
  tx: TransactionClient,
  { personId, ...message }: Owed & { personId: string },
): Promise<void> {
  return oweMessages(tx, { ...message, personIds: [personId] });
}
