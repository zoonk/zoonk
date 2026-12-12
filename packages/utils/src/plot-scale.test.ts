import { describe, expect, it } from "vitest";
import {
  createLinearScale,
  formatTicks,
  getChartValueAxis,
  getPlotAxes,
  niceDomain,
  niceTicks,
} from "./plot-scale";

describe(createLinearScale, () => {
  it("maps data onto pixels and back, including flipped ranges", () => {
    const scale = createLinearScale({ domain: [0, 10], range: [100, 0] });

    expect(scale.toPixel(0)).toBe(100);
    expect(scale.toPixel(2.5)).toBe(75);
    expect(scale.toValue(75)).toBe(2.5);
  });

  it("puts everything in the middle when the domain is flat", () => {
    expect(createLinearScale({ domain: [5, 5], range: [0, 100] }).toPixel(5)).toBe(50);
  });
});

describe(niceTicks, () => {
  it("returns round ticks inside the domain without float noise", () => {
    expect(niceTicks([0, 100], 4)).toStrictEqual([0, 25, 50, 75, 100]);
    expect(niceTicks([1960, 2020], 3)).toStrictEqual([1960, 1980, 2000, 2020]);
    expect(niceTicks([0, 0.3], 3)).toStrictEqual([0, 0.1, 0.2, 0.3]);
    expect(niceTicks([0, 0.9], 4)).toStrictEqual([0, 0.25, 0.5, 0.75]);
  });
});

describe(niceDomain, () => {
  it("starts at zero when every value is on one side of it, with round ends", () => {
    expect(niceDomain([317, 414])).toStrictEqual([0, 600]);
    expect(niceDomain([-3, 8])).toStrictEqual([-5, 10]);
  });

  it("hugs the data for line charts far from zero", () => {
    expect(niceDomain([317, 414], { includeZero: false })).toStrictEqual([300, 425]);
  });

  it("centers a flat line instead of resting it on the bottom", () => {
    expect(niceDomain([5, 5], { includeZero: false })).toStrictEqual([4, 6]);
    expect(niceDomain([0.5], { includeZero: false })).toStrictEqual([0.4, 0.6]);
    expect(niceDomain([0, 0])).toStrictEqual([0, 1]);
  });

  it("ignores values that can't be drawn", () => {
    expect(niceDomain([Number.NaN, 4])).toStrictEqual([0, 4]);
    expect(niceDomain([])).toStrictEqual([0, 1]);
    expect(niceDomain([], { includeZero: false })).toStrictEqual([0, 1]);
  });
});

describe(getChartValueAxis, () => {
  it.each([
    { axisStart: 31, ticks: [31, 35, 40], values: [35, 40] },
    { axisStart: 19, ticks: [19, 50, 75, 100], values: [40, 100] },
    { axisStart: 3.2, ticks: [3.2, 4, 5, 6], values: [3.5, 4.1] },
  ])(
    "labels the cut at $axisStart in preference to a nearby tick",
    ({ axisStart, ticks, values }) => {
      expect(
        getChartValueAxis({ axisStart, chart: "bar", series: [{ values }] }).ticks,
      ).toStrictEqual(ticks);
    },
  );

  it("labels the baseline the lesson asks a reader to find", () => {
    const axis = getChartValueAxis({
      axisStart: 75,
      chart: "bar",
      series: [{ values: [78, 80, 83] }],
    });

    expect(axis.ticks).toStrictEqual([75, 80, 90, 100]);
  });

  it("honors an explicit axis start and filters fractional ticks for whole-number values", () => {
    expect(
      getChartValueAxis({ axisStart: 9, chart: "line", series: [{ values: [9, 10, 11] }] }),
    ).toStrictEqual({ domain: [9, 11], ticks: [9, 10, 11], values: [9, 10, 11] });
  });
});

describe(getPlotAxes, () => {
  it("uses numeric x spacing and includes references only in the y domain", () => {
    const { x, y } = getPlotAxes({
      references: [{ y: 40 }],
      series: [
        {
          points: [
            { x: 10, y: 27 },
            { x: 11, y: 25 },
            { x: 20, y: 30 },
          ],
        },
      ],
    });

    expect(x).toStrictEqual({ domain: [10, 20], ticks: [10, 12, 14, 16, 18, 20] });
    expect(y).toStrictEqual({ domain: [25, 40], ticks: [25, 30, 35, 40] });

    const scale = createLinearScale({ domain: x.domain, range: [0, 100] });

    expect(scale.toPixel(11)).toBe(10);
  });

  it("keeps fractional ticks only when the data has fractions", () => {
    const axes = getPlotAxes({
      references: [],
      series: [
        {
          points: [
            { x: 1, y: 0.5 },
            { x: 10, y: 1.5 },
          ],
        },
      ],
    });

    expect(axes.x.ticks).toStrictEqual([2, 4, 6, 8, 10]);
    expect(axes.y.ticks).toStrictEqual([0.5, 0.75, 1, 1.25, 1.5]);
  });

  it("puts a single point in the middle of both axes", () => {
    const { x, y } = getPlotAxes({ references: [], series: [{ points: [{ x: 3, y: 952.5 }] }] });

    expect(x.domain).toStrictEqual([2, 4]);
    expect(y.domain[0] + y.domain[1]).toBeCloseTo(952.5 * 2);
    expect(createLinearScale({ domain: x.domain, range: [0, 100] }).toPixel(3)).toBe(50);
  });
});

describe(formatTicks, () => {
  it("prints as many decimals as the step between ticks needs, so no two ticks read the same", () => {
    expect(formatTicks({ axis: "y", locale: "en", ticks: [1000, 1000.5, 1001] })).toStrictEqual([
      "1,000",
      "1,000.5",
      "1,001",
    ]);

    expect(formatTicks({ axis: "y", locale: "en", ticks: [0, 0.25, 0.5] })).toStrictEqual([
      "0",
      "0.25",
      "0.5",
    ]);
  });

  it("shortens large numbers only when every shortened tick stays exact", () => {
    expect(formatTicks({ axis: "y", locale: "en", ticks: [10_000, 10_100, 10_200] })).toStrictEqual(
      ["10K", "10.1K", "10.2K"],
    );

    expect(formatTicks({ axis: "y", locale: "en", ticks: [10_000, 10_025, 10_050] })).toStrictEqual(
      ["10,000", "10,025", "10,050"],
    );

    expect(formatTicks({ axis: "y", locale: "ja", ticks: [10_000, 10_050, 10_100] })).toStrictEqual(
      ["10,000", "10,050", "10,100"],
    );
  });
});
