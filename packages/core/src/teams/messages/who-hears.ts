import { asc, foundRow } from "@zoonk/db";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { type Reads } from "../access/open-door";
import { type TeamsMessageKind } from "./message-facts";
import { getMessageMoment } from "./owe-message";

/**
 * When a message leaves, on the company's clock and written as if that were UTC. Null: it leaves now. Whoever is
 * somewhere else has it at their own nine o'clock, and nobody here is told of that: the company never learns where
 * somebody is.
 */
export const leavesAtSchema = z.date().nullable();

export const hearsSchema = z.object({
  /** By when everybody has it. */
  leavesAt: leavesAtSchema,
  /** Who can get it. */
  people: z.int().nonnegative(),
  /** Who has neither an email here nor an account, so nothing we write reaches them. */
  without: z.array(z.string()),
});

export type Hears = z.output<typeof hearsSchema>;

export function toWallClock(moment: Date, timeZone: string): Date {
  return new Date(moment.getTime() + getTimeZoneOffsetMs({ date: moment, timeZone }));
}

type Clocks = Reads<"teamsCompanies" | "teamsGroups" | "teamsPeople">;

/** These people with the hours they work, read apart since a team's or a company's come with nobody's row. */
export async function findClocked(db: Clocks, personIds: readonly string[]) {
  const [people, groups, company] = await Promise.all([
    db.query.teamsPeople.findMany({
      columns: { email: true, id: true, name: true, userId: true },
      orderBy: { id: "asc" },
      where: { id: { in: [...personIds] }, leftOn: { isNull: true } },
      with: {
        groups: {
          columns: { groupId: true },
          orderBy: (row) => [asc(row.joinedOn), asc(row.groupId)],
        },
      },
    }),
    db.query.teamsGroups.findMany({ columns: { id: true, workingHours: true } }),
    db.query.teamsCompanies
      .findFirst({ columns: { timeZone: true, workingHours: true } })
      .then(foundRow),
  ]);

  const hoursOf = new Map(groups.map(({ id, workingHours }) => [id, workingHours]));

  return people.map(({ groups: theirs, ...person }) => ({
    ...person,
    company,
    groups: theirs.map(({ groupId }) => ({ group: { workingHours: hoursOf.get(groupId) } })),
  }));
}

type Clocked = Awaited<ReturnType<typeof findClocked>>[number];

export function findLeavesAt(
  person: Clocked,
  { kind, now, sentAt = now }: { kind: TeamsMessageKind; now: Date; sentAt?: Date },
): Date | null {
  const here = { ...person, awayFrom: null, awayUntil: null, timeZone: null };
  const moment = getMessageMoment(here, { after: sentAt, kind });
  return moment && moment > now ? toWallClock(moment, person.company.timeZone) : null;
}

function isReached({ email, userId }: Clocked): boolean {
  return email !== null || userId !== null;
}

/** What `oweMessages` would do for these people now, for a page that says it. */
export async function findWhoHears(
  db: Clocks,
  {
    exceptId,
    kind,
    now,
    personIds,
  }: {
    /** Whoever presses, who isn't written to about it. */
    exceptId?: string;
    kind: TeamsMessageKind;
    now: Date;
    personIds: readonly string[];
  },
): Promise<Hears> {
  const people = await findClocked(db, personIds);

  const reached = people.filter((person) => isReached(person));

  const later = reached
    .filter(({ id }) => id !== exceptId)
    .flatMap((person) => findLeavesAt(person, { kind, now }) ?? []);

  return {
    leavesAt: later.toSorted((a, b) => Number(b) - Number(a))[0] ?? null,
    people: reached.length,
    without: people.filter((person) => !isReached(person)).map(({ name }) => name),
  };
}
