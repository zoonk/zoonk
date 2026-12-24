import "server-only";
import { type TeamsWork } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";
import { CLOCK, readClock } from "../../messages/owe-message";
import { type PathThing } from "../path-contract";
import { type Who, findPlaces } from "./find-who";
import { addWorkingDays, countWorkingDays } from "./month-days";

/** One row of somebody's first month, on the day it's for them. */
export type MonthItem = Pick<TeamsWork, "doneOn" | "dueOn" | "startedOn"> & {
  at: string | null;
  /** Its number in the month: 1 is their first day and 0 the one before. */
  day: number;
  isRequired: boolean;
  kind: PathThing["kind"];
  title: string;
  who: Who | null;
  workId: string;
};

export type Month = {
  items: MonthItem[];
  /** The last day something of it is for. */
  lastDay: Date;
  startsOn: Date;
  workingDays: readonly number[];
};

const WEEKS = 4;

function sortItems<Item extends Pick<MonthItem, "at" | "dueOn"> & { index: number }>(
  items: readonly Item[],
): Item[] {
  const hour = ({ at }: Item) => at ?? "24:00";

  return items.toSorted(
    (a, b) =>
      Number(a.dueOn) - Number(b.dueOn) || hour(a).localeCompare(hour(b)) || a.index - b.index,
  );
}

/**
 * Somebody's first month as it stands: every row they have, on its day, and who each one names today. Null for
 * whoever has none. Two at once, such as the company's and their team's, are one.
 */
export async function readMonth(
  db: SystemDb,
  { personId, today }: { personId: string; today: Date },
): Promise<Month | null> {
  const months = await readMonths(db, { personIds: [personId], today });
  return months.get(personId) ?? null;
}

export async function readMonths(
  db: SystemDb,
  { personIds, today }: { personIds: readonly string[]; today: Date },
): Promise<Map<string, Month>> {
  const works = await db.teamsWork.findMany({
    include: {
      assignment: true,
      person: { include: CLOCK },
      situation: { select: { title: true } },
      training: { select: { cardId: true, title: true } },
    },
    orderBy: { id: "asc" },
    where: { assignment: { pathId: { not: null } }, personId: { in: [...personIds] } },
  });

  const places = await findPlaces(db, works);

  const placed = works.flatMap(({ assignment, id: workId, situation, training, ...work }) => {
    const place = places.get(workId);

    if (!place || !work.dueOn) {
      return [];
    }

    const { given, who } = place;

    return [
      {
        at: given.row.thing.at,
        day: given.row.thing.day,
        doneOn: work.doneOn,
        dueOn: work.dueOn,
        index: given.index,
        isRequired: Boolean(training?.cardId),
        kind: given.row.thing.kind,
        pathId: given.pathId,
        person: work.person,
        personId: work.personId,
        startedOn: work.startedOn,
        title: training?.title ?? situation?.title ?? assignment.words ?? "",
        who,
        workId,
      },
    ];
  });

  const toMonth = (mine: typeof placed): Month | null => {
    const lastOf = (items: typeof placed) => Math.max(...items.map(({ dueOn }) => Number(dueOn)));

    const paths = [...Map.groupBy(mine, ({ pathId }) => pathId).values()].toSorted(
      (a, b) => lastOf(b) - lastOf(a),
    );

    const current = paths.filter((items) => lastOf(items) >= Number(today));
    const items = (current.length > 0 ? current : paths.slice(0, 1)).flat();
    const ordered = items.toSorted((a, b) => a.day - b.day);
    const first = ordered.find(({ day }) => day > 0) ?? ordered[0];

    if (!first) {
      return null;
    }

    const workingDays = readClock(first.person).hours.days;

    return {
      items: sortItems(items).map(
        ({ index: _index, pathId: _pathId, person: _person, personId: _personId, ...item }) => item,
      ),
      lastDay: new Date(lastOf(items)),
      startsOn: addWorkingDays(first.dueOn, 1 - first.day, workingDays),
      workingDays,
    };
  };

  return new Map(
    [...Map.groupBy(placed, ({ personId }) => personId)].flatMap(([personId, mine]) => {
      const month = toMonth(mine);
      return month ? [[personId, month] as const] : [];
    }),
  );
}

export function isOver({ lastDay }: Pick<Month, "lastDay">, today: Date): boolean {
  return lastDay < today;
}

/** Which week of it this is, of how many. 0 before they start. It's longer for whoever was away. */
export function findWeek(
  { lastDay, startsOn, workingDays: days }: Pick<Month, "lastDay" | "startsOn" | "workingDays">,
  today: Date,
): { week: number; weeks: number } {
  const toWeek = (day: Date) =>
    Math.floor(countWorkingDays({ days, from: startsOn, to: day }) / days.length) + 1;

  const weeks = Math.max(WEEKS, toWeek(lastDay));
  return { week: today < startsOn ? 0 : Math.min(weeks, toWeek(today)), weeks };
}
