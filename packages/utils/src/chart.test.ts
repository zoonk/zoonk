import { describe, expect, it } from "vitest";
import { buildChartData, formatLabel, isValidChartPayload } from "./chart";

describe(isValidChartPayload, () => {
  it("returns false when first element has no payload property", () => {
    expect(isValidChartPayload([{ value: 1 }])).toBe(false);
  });

  it("returns true for a valid chart payload", () => {
    const payload = [{ payload: { name: "A", value: 10 } }];

    expect(isValidChartPayload(payload)).toBe(true);
  });
});

describe(formatLabel, () => {
  it("formats UTC midnight date correctly (no timezone shift)", () => {
    const date = new Date("2026-03-01T00:00:00Z");
    const result = formatLabel(date, "month", "en");

    expect(result).toContain("Mar");
    expect(result).toContain("1");
  });
});

describe(buildChartData, () => {
  const rawPoints = [
    { count: 10, date: new Date(Date.UTC(2026, 0, 5)) },
    { count: 20, date: new Date(Date.UTC(2026, 0, 6)) },
    { count: 30, date: new Date(Date.UTC(2026, 0, 20)) },
    { count: 40, date: new Date(Date.UTC(2026, 1, 10)) },
  ];

  it("returns daily data points for 'month' period (no aggregation)", () => {
    const result = buildChartData(rawPoints, "month", "en");

    expect(result).toHaveLength(4);
    expect(result.map((dataPoint) => dataPoint.value)).toStrictEqual([10, 20, 30, 40]);
  });

  it("aggregates to monthly sums for 'year' period", () => {
    const result = buildChartData(rawPoints, "year", "en");

    expect(result).toHaveLength(2);
    expect(result.map((dataPoint) => dataPoint.value)).toStrictEqual([60, 40]);
  });

  it("orders aggregated points by date when the input is unsorted", () => {
    const result = buildChartData(rawPoints.toReversed(), "year", "en");

    expect(result.map(({ date, value }) => ({ date, value }))).toStrictEqual([
      { date: "2026-01-01T00:00:00.000Z", value: 60 },
      { date: "2026-02-01T00:00:00.000Z", value: 40 },
    ]);
  });

  it("aggregates to yearly sums for 'all' period", () => {
    const crossYearPoints = [
      { count: 10, date: new Date(Date.UTC(2025, 3, 5)) },
      { count: 20, date: new Date(Date.UTC(2025, 8, 6)) },
      { count: 30, date: new Date(Date.UTC(2026, 1, 10)) },
    ];

    const result = buildChartData(crossYearPoints, "all", "en");

    expect(result).toHaveLength(2);
    expect(result.map((dataPoint) => dataPoint.value)).toStrictEqual([30, 30]);
    expect(result.map((dataPoint) => dataPoint.label)).toStrictEqual(["2025", "2026"]);
  });
});
