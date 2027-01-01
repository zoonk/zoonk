/** Something a lesson keeps some of: how many each screen holds, by its `drop`, and how many have to stay. */
export type DropNeed = { least: number; of: Readonly<Record<string, number>> };

/** Whether what's left of a lesson is one still, once all of these are out. */
export function canGoWithout(needs: readonly DropNeed[], dropped: readonly string[]): boolean {
  return needs.every(
    ({ least, of }) =>
      Object.entries(of).reduce(
        (sum, [drop, count]) => (dropped.includes(drop) ? sum : sum + count),
        0,
      ) >= least,
  );
}
