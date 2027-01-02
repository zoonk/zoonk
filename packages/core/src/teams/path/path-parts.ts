export const BEFORE_DAY_ONE = 0;

export const LAST_DAY = 30;

const LAST_OF_WEEK_ONE = 5;

export const PATH_PARTS = ["before", "dayOne", "weekOne", "monthOne"] as const;

export type PathPart = (typeof PATH_PARTS)[number];

export const PART_STARTS: Record<PathPart, number> = {
  before: BEFORE_DAY_ONE,
  dayOne: 1,
  monthOne: LAST_OF_WEEK_ONE + 1,
  weekOne: 2,
};

export function partOfDay(day: number): PathPart {
  if (day <= BEFORE_DAY_ONE) {
    return "before";
  }

  if (day === 1) {
    return "dayOne";
  }

  return day <= LAST_OF_WEEK_ONE ? "weekOne" : "monthOne";
}

function compareHours(a: string | null, b: string | null): number {
  return (a ?? "24:00").localeCompare(b ?? "24:00");
}

type Planned = { at: string | null; day: number; dueOn: Date | null; index: number };

/** In the order somebody planned them, whoever reads them. */
export function byPlan(a: Planned, b: Planned): number {
  return (
    Number(a.dueOn) - Number(b.dueOn) ||
    a.day - b.day ||
    compareHours(a.at, b.at) ||
    a.index - b.index
  );
}

export function sortRows<Row extends { thing: { at: string | null; day: number } }>(
  rows: readonly Row[],
): Row[] {
  return rows.toSorted((a, b) => a.thing.day - b.thing.day || compareHours(a.thing.at, b.thing.at));
}
