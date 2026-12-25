export function aggregateByPeriod<T extends { date: Date }>(
  dataPoints: T[],
  getValue: (point: T) => number,
  period: "month" | "year",
): { date: Date; value: number }[] {
  const totals = new Map<number, number>();

  for (const point of dataPoints) {
    const month = period === "year" ? 0 : point.date.getUTCMonth();
    const start = Date.UTC(point.date.getUTCFullYear(), month, 1);
    totals.set(start, (totals.get(start) ?? 0) + getValue(point));
  }

  return [...totals]
    .toSorted(([first], [second]) => first - second)
    .map(([start, value]) => ({ date: new Date(start), value }));
}
