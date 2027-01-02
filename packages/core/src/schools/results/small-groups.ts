/** Fewer than this and a number is a child's, not a group's. */
export const FEWEST_STUDENTS = 5;

/**
 * The rows of one group that are shown, such as the classes of a grade or the schools of a town. A handful of
 * students stays out, and so does the next smallest while what's left out is still a handful, since the group's
 * own number would give it away.
 */
export function listShown<Row>({
  count,
  idOf,
  rows,
}: {
  /** How many different students are in some of them together. */
  count: (rows: readonly Row[]) => number;
  idOf: (row: Row) => string;
  rows: readonly Row[];
}): Row[] {
  // The same one each time when two are as small, or two looks would show both.
  const bySize = rows.toSorted((a, b) => count([a]) - count([b]) || idOf(a).localeCompare(idOf(b)));

  const few = bySize.filter((row) => count([row]) < FEWEST_STUDENTS);
  const isGivenAway = few.length > 0 && count(few) < FEWEST_STUDENTS;
  return bySize.slice(few.length + (isGivenAway ? 1 : 0));
}
