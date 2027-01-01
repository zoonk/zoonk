import { latest } from "@zoonk/utils/calendar-day";
import { type PathThing } from "../path-contract";
import { BEFORE_DAY_ONE } from "../path-parts";
import { type WorkingDays, addWorkingDays, countWorkingDays, toDate } from "./month-days";

export type MonthRow = { day: number; from: Date | null; pathId: string; rowId: string };

export type HeldRow = Pick<MonthRow, "day" | "pathId" | "rowId"> & { kind: PathThing["kind"] };

export type NewPerson = {
  back: { awayFrom: Date; on: Date } | null;
  firstDay: Date | null;
  groups: readonly { addedAt: Date; groupId: string; joinedOn: Date }[];
  id: string;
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
  whoeverJoins: boolean;
};

/** Whoever worked there already when it was given has nothing to start, wherever they're listed since. */
function cameAfter({ createdAt, givenOn }: GivenMonth, { firstDay, stay }: NewPerson): boolean {
  return (!stay || stay.openedAt > createdAt) && !(firstDay && firstDay < givenOn);
}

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
 * Being away moves every row from a day on, so one that's further than the rest of them was moved by itself
 * and says nothing. Nor does a question somebody put off.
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
 * Null when it isn't for now: its day went by before they had it, or they aren't there yet and it isn't what
 * makes their place ready. What they'd have had by then, but for a course nobody had written or their days away, is
 * still theirs. Only what's for before day one is due before the day they can be told of it.
 */
export function findRowDay(
  { day, pathId }: Pick<MonthRow, "day" | "pathId">,
  {
    cameOn,
    givenOn,
    held,
    person: { back, stay, toldOn, workingDays: days },
    start,
    today,
  }: {
    /** Until when its course may have been missing. Null for what was there from the start. */
    cameOn: Date | null;
    /** When it was put in the month. */
    givenOn: Date;
    held: Parameters<typeof findDelay>[0];
    person: Pick<NewPerson, "back" | "stay" | "workingDays"> & { toldOn: Date };
    start: Date;
    today: Date;
  },
): Date | null {
  if (!stay && day > 0) {
    return null;
  }

  const delay = findDelay(held, { day, days, pathId, start });
  const due = addWorkingDays(toDate(day, { days, start }), delay, days);
  const last = latest(due, start);

  if (last >= today) {
    return latest(due, day === BEFORE_DAY_ONE ? today : toldOn);
  }

  const wasMissing = cameOn !== null && last <= cameOn;
  const wasAway = back !== null && last >= back.awayFrom;
  return givenOn <= last && (wasMissing || wasAway) ? toldOn : null;
}
