import { type TeamsWork } from "@zoonk/db";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import "server-only";
import { type SystemDb } from "../../access/system-db";
import { CLOCK, readClock } from "../../messages/owe-message";
import { type PersonLook } from "../../people/person-look-contract";
import { PICTURED_SITUATION, PICTURED_TRAINING, readPictures } from "../../pictures/read-pictures";
import { type PathThing } from "../path-contract";
import { type Who, findPlaces } from "./find-who";
import { IN_A_MONTH } from "./in-a-month";
import { addWorkingDays, countWorkingDays } from "./month-days";

export type MonthItem = Pick<TeamsWork, "doneOn" | "dueOn" | "startedOn"> & {
  at: string | null;
  day: number;
  isRequired: boolean;
  kind: PathThing["kind"];
  picture: LessonIcon | null;
  title: string;
  who: (Who & { look: PersonLook }) | null;
  workId: string;
};

export type Month = {
  items: MonthItem[];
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
  const works = await db.query.teamsWorks.findMany({
    orderBy: { id: "asc" },
    where: { ...IN_A_MONTH, personId: { in: [...personIds] } },
    with: {
      assignment: true,
      person: { ...CLOCK },
      situation: { columns: { ...PICTURED_SITUATION, title: true } },
      training: { columns: { ...PICTURED_TRAINING, title: true } },
    },
  });

  const [places, pictureOf] = await Promise.all([
    findPlaces(db, works),
    readPictures(works.flatMap(({ situation, training }) => [training, situation])),
  ]);

  const lookOf = await db.findLooks([...places.values()].flatMap(({ who }) => who?.id ?? []));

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
        picture: pictureOf(training, situation),
        startedOn: work.startedOn,
        title: training?.title ?? situation?.title ?? assignment.words ?? "",
        who: who && { ...who, look: lookOf(who.id) },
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

export function findWeek(
  { lastDay, startsOn, workingDays: days }: Pick<Month, "lastDay" | "startsOn" | "workingDays">,
  today: Date,
): { week: number; weeks: number } {
  const toWeek = (day: Date) =>
    Math.floor(countWorkingDays({ days, from: startsOn, to: day }) / days.length) + 1;

  const weeks = Math.max(WEEKS, toWeek(lastDay));
  return { week: today < startsOn ? 0 : Math.min(weeks, toWeek(today)), weeks };
}
