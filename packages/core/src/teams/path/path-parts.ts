/** The day before somebody starts, when what they need is made ready. */
export const BEFORE_DAY_ONE = 0;

/** The last day a first month has something on. */
export const LAST_DAY = 30;

const LAST_OF_WEEK_ONE = 5;

/** Where a page puts a day. */
export const PATH_PARTS = ["before", "dayOne", "weekOne", "monthOne"] as const;

export type PathPart = (typeof PATH_PARTS)[number];

/** The first day of each. */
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

/** By day, then by hour, then as somebody left them. What has no hour goes after what does. */
export function sortRows<Row extends { thing: { at: string | null; day: number } }>(
  rows: readonly Row[],
): Row[] {
  const hour = ({ thing }: Row) => thing.at ?? "24:00";
  return rows.toSorted((a, b) => a.thing.day - b.thing.day || hour(a).localeCompare(hour(b)));
}
