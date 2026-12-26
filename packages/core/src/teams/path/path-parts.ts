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

export function compareHours(a: string | null, b: string | null): number {
  return (a ?? "24:00").localeCompare(b ?? "24:00");
}

export function sortRows<Row extends { thing: { at: string | null; day: number } }>(
  rows: readonly Row[],
): Row[] {
  return rows.toSorted((a, b) => a.thing.day - b.thing.day || compareHours(a.thing.at, b.thing.at));
}
