import "server-only";
import { type TransactionClient, asc, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { ROWS_A_WRITE, inTurn } from "../../_utils/in-turn";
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

/** Somebody is at the door while it waits. */
const AT_ANY_HOUR: ReadonlySet<string> = new Set<TeamsMessageKind>(["asked"]);

export function getMessageMoment(
  person: Clock,
  { after, kind }: { after: Date; kind: string },
): Date | null {
  const { hours, timeZone } = readClock(person);
  const moment = AT_ANY_HOUR.has(kind) ? after : getWorkingMoment({ after, hours, timeZone });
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
    const moment = getMessageMoment(person, { after: notBefore, kind }) ?? notBefore;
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
