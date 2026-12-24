/** Highest cost first. One without a price opens the list, since what it cost isn't known. */
export function sortByCost<Row extends { costUsd: number | null }>(rows: readonly Row[]): Row[] {
  return rows.toSorted((a, b) =>
    a.costUsd === null || b.costUsd === null
      ? Number(b.costUsd === null) - Number(a.costUsd === null)
      : b.costUsd - a.costUsd,
  );
}
