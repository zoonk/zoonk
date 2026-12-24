import { latest } from "../../work/_utils/days";
import { type PathThing } from "../path-contract";
import { type WorkingDays, addWorkingDays, countWorkingDays, toDate } from "./month-days";

/** What tells when a row of a first month is for each person. */
export type MonthRow = {
  day: number;
  /** The day one person starts it. Null: each one's own first day. */
  from: Date | null;
  pathId: string;
  rowId: string;
};

/** A row somebody has already, and the day it's for now. */
export type HeldRow = Pick<MonthRow, "day" | "pathId" | "rowId"> & { kind: PathThing["kind"] };

export type NewPerson = {
  /** When they came back after being away, and since when they were. */
  back: { awayFrom: Date; on: Date } | null;
  /** What the company says their first day is. */
  firstDay: Date | null;
  groups: readonly { addedAt: Date; groupId: string; joinedOn: Date }[];
  id: string;
  /** Null for somebody whose first day is ahead. */
  stay: { fromDay: Date; openedAt: Date } | null;
  workingDays: WorkingDays;
};

type GivenMonth = {
  createdAt: Date;
  forEveryone: boolean;
  givenOn: Date;
  groupIds: ReadonlySet<string>;
  month: MonthRow;
  personIds: ReadonlySet<string>;
  /** Off once nobody new gets it. Whoever is in it goes on. */
  whoeverJoins: boolean;
};

/** Whoever worked there already when it was given has nothing to start, wherever they're listed since. */
function cameAfter({ createdAt, givenOn }: GivenMonth, { firstDay, stay }: NewPerson): boolean {
  return (!stay || stay.openedAt > createdAt) && !(firstDay && firstDay < givenOn);
}

/** The day somebody starts a first month, or null when it isn't for them. */
export function findMonthStart(
  given: GivenMonth,
  person: NewPerson & { works: readonly { row: HeldRow | null }[] },
): Date | null {
  const { createdAt, forEveryone, groupIds, month, personIds, whoeverJoins } = given;
  const { back, firstDay, groups, id, stay } = person;
  const arrived = stay?.fromDay ?? firstDay;

  // Somebody already there who changed teams since starts the new one's on the day they joined it.
  const hasMovedIn = ({ addedAt, joinedOn }: (typeof groups)[number]) =>
    stay !== null && addedAt > createdAt && addedAt > stay.openedAt && joinedOn > stay.fromDay;

  const toStart = (): Date | null => {
    if (month.from) {
      return personIds.has(id) ? month.from : null;
    }

    const isInIt = person.works.some(({ row }) => row?.pathId === month.pathId);

    if (!arrived || (!whoeverJoins && !isInIt)) {
      return null;
    }

    const isNew = cameAfter(given, person);

    if (isNew && forEveryone) {
      return arrived;
    }

    const [joined] = groups
      .filter(({ groupId }) => groupIds.has(groupId))
      .filter((group) => isNew || hasMovedIn(group))
      .map(({ joinedOn }) => latest(joinedOn, arrived))
      .toSorted((a, b) => Number(a) - Number(b));

    return joined ?? null;
  };

  const start = toStart();
  return start && back && start >= back.awayFrom ? latest(start, back.on) : start;
}

/**
 * How far their month is from where it would be on this day: later by the days they were away. Being away moves
 * every row from a day on, so one that's further than the rest of them was moved by itself and says nothing. Nor
 * does a question somebody put off.
 */
function findDelay(
  held: readonly { dueOn: Date | null; row: HeldRow | null }[],
  { day, days, pathId, start }: { day: number; days: WorkingDays; pathId: string; start: Date },
): number {
  const rows = held.flatMap(({ dueOn, row }) =>
    dueOn && row?.pathId === pathId && row.kind !== "say" ? [{ day: row.day, dueOn }] : [],
  );

  const last = Math.max(...rows.map((row) => row.day));

  const delays = rows
    .filter((row) => row.day >= Math.min(day, last))
    .map((row) => {
      const planned = toDate(row.day, { days, start });

      return (
        countWorkingDays({ days, from: planned, to: row.dueOn }) -
        countWorkingDays({ days, from: row.dueOn, to: planned })
      );
    });

  return delays.length > 0 ? Math.min(...delays) : 0;
}

/**
 * The day a row is for somebody who gets it now. Null when it isn't for now: its day went by before they had it,
 * or they aren't there yet and it isn't what makes their place ready.
 */
export function findRowDay(
  { day, pathId }: Pick<MonthRow, "day" | "pathId">,
  {
    held,
    person: { stay, workingDays: days },
    start,
    today,
  }: {
    held: Parameters<typeof findDelay>[0];
    person: Pick<NewPerson, "stay" | "workingDays">;
    start: Date;
    today: Date;
  },
): Date | null {
  if (!stay && day > 0) {
    return null;
  }

  const delay = findDelay(held, { day, days, pathId, start });
  const due = addWorkingDays(toDate(day, { days, start }), delay, days);
  const isOver = latest(due, start) < today;
  return isOver ? null : latest(due, today);
}
