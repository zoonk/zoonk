export type RateTrendRow = { date: Date; denominator: bigint; numerator: bigint };

/** An empty bucket has no rate. A bucket with a denominator and no successes has an honest 0%. */
export function toRateTrendPoints(rows: RateTrendRow[]) {
  return rows
    .filter((row) => row.denominator > 0n)
    .map((row) => ({
      count: (Number(row.numerator) / Number(row.denominator)) * 100,
      date: row.date,
    }));
}
