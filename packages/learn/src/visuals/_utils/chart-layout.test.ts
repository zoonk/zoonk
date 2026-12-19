import { type ChartVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { assert, integer, property, stringMatching, uniqueArray } from "fast-check";
import { describe, expect, it } from "vitest";
import { getLabelWidth } from "./category-labels";
import {
  type ColumnLayout,
  PADDING,
  type RowLayout,
  getLayout,
  pointLabelOffset,
} from "./chart-layout";

const visual: ChartVisual = {
  axisStart: null,
  categories: ["May", "Jun", "Jul"],
  categoryLabel: "Month",
  chart: "bar",
  kind: "chart",
  series: [{ name: "Letters", values: [35, 36, 40] }],
  source: null,
  title: "Letters answered",
  unit: null,
  valueLabel: "Letters",
};

function seriesOf(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    name: `Series ${String(index + 1)}`,
    values: [35, 36, 40],
  }));
}

const REGIONS = ["Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"];

/** How wide the chart draws inside its card on a 320 and a 390 px phone. */
const NARROW = 254;
const WIDE = 324;

function layoutFor(chart: ChartVisual, width: number) {
  return getLayout({ formatTick: String, formatValue: String, visual: chart, width });
}

function columns(layout: ColumnLayout | RowLayout): ColumnLayout {
  if (layout.orientation !== "vertical") {
    throw new Error("Expected upright bars.");
  }

  return layout;
}

function rows(layout: ColumnLayout | RowLayout): RowLayout {
  if (layout.orientation !== "horizontal") {
    throw new Error("Expected sideways bars.");
  }

  return layout;
}

function valueLabelEdges({ layout, value }: { layout: RowLayout; value: number }) {
  const end = layout.x.toPixel(value);
  const room = getLabelWidth(String(value));

  return value < layout.origin
    ? { left: end - room, right: end }
    : { left: end, right: end + room };
}

describe(getLayout, () => {
  it("lays bars on their side when several series leave too little room for values", () => {
    const lines: ChartVisual = { ...visual, chart: "line", series: seriesOf(12) };

    expect(layoutFor({ ...visual, series: seriesOf(2) }, WIDE).orientation).toBe("vertical");
    expect(layoutFor({ ...visual, series: seriesOf(12) }, WIDE).orientation).toBe("horizontal");
    expect(layoutFor(lines, WIDE).orientation).toBe("vertical");
  });

  it("widens the axis so a long tick label isn't cut off", () => {
    const layout = columns(
      getLayout({
        formatTick: (tick) => `${tick} hours/day`,
        formatValue: String,
        visual,
        width: 320,
      }),
    );

    expect(layout.left).toBeGreaterThan(PADDING.left);
    expect(layout.yTicks.every((tick) => getLabelWidth(tick.label) <= layout.left)).toBe(true);
  });

  it("keeps the middle points identifiable when region names do not fit", () => {
    const chart: ChartVisual = {
      ...visual,
      categories: REGIONS,
      chart: "line",
      series: [{ name: "Share", values: [18, 42, 64, 30, 22] }],
    };

    const { labels } = columns(layoutFor(chart, NARROW));

    expect(
      labels.lines.map(([marker]) => labels.key.find((entry) => entry.marker === marker)?.label),
    ).toStrictEqual(REGIONS);
  });

  it.each([
    { categories: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), period: "months" },
    { categories: Array.from({ length: 10 }, (_, index) => String(2015 + index)), period: "years" },
  ])("keeps $period on a narrow axis", ({ categories }) => {
    const layout = columns(
      layoutFor(
        {
          ...visual,
          categories,
          chart: "line",
          series: [{ name: "Visits", values: categories.map((_, index) => index) }],
        },
        NARROW,
      ),
    );

    const { labels } = layout;

    expect(layout.labelCenters[0]).toBe(layout.center(0));
    expect(labels.key).toStrictEqual([]);
    expect(labels.step).toBeGreaterThan(1);
    expect(labels.lines.flat()).toStrictEqual(categories);
  });

  it("prints a cropped axis's ticks with the decimals that tell them apart", () => {
    const layout = columns(
      getLayout({
        formatTick: (value, options) => formatLocalizedNumber({ ...options, locale: "en", value }),
        formatValue: String,
        visual: {
          ...visual,
          axisStart: 10_000,
          chart: "line",
          series: [{ name: "Visitors", values: [10_050, 10_200, 10_380] }],
        },
        width: WIDE,
      }),
    );

    expect(layout.yTicks.map((tick) => tick.label)).toStrictEqual([
      "10K",
      "10.1K",
      "10.2K",
      "10.3K",
      "10.4K",
    ]);
  });

  it("lays the published bars sideways when the names fit but the percentages do not", () => {
    const chart = {
      ...visual,
      categories: REGIONS,
      series: [{ name: "Literacy rate", values: [91.84, 85.79, 96.08, 96.55, 94.94] }],
    };

    const layout = (width: number) =>
      getLayout({
        formatTick: (value) => `${value}%`,
        formatValue: (value) => `${value}%`,
        textWidth: (label, weight) => label.length * (weight === "medium" ? 8 : 6),
        visual: chart,
        width,
      });

    expect(layout(360)).toMatchObject({ orientation: "horizontal", showValues: true });
    expect(layout(520).orientation).toBe("vertical");
  });

  it("runs a negative bar left of zero, with its value on the left inside the chart", () => {
    const change = {
      ...visual,
      categories: REGIONS,
      series: [{ name: "A", values: [-12, 40, 25, -3, 8] }],
    };

    const layout = rows(layoutFor(change, NARROW));

    expect(layout.showValues).toBe(true);
    expect(layout.x.toPixel(-12)).toBeLessThan(layout.x.toPixel(layout.origin));

    for (const value of change.series[0]?.values ?? []) {
      const edges = valueLabelEdges({ layout, value });

      expect(edges.left).toBeGreaterThanOrEqual(0);
      expect(edges.right).toBeLessThanOrEqual(NARROW);
    }
  });

  it("starts sideways bars where a cropped axis starts", () => {
    const cropped = {
      ...visual,
      axisStart: 31,
      categories: REGIONS,
      series: [{ name: "A", values: [35, 36, 40, 38, 33] }],
    };

    const layout = rows(layoutFor(cropped, NARROW));

    expect(layout.origin).toBe(31);
    expect(layout.x.domain[0]).toBe(31);
    expect(layout.xTicks.map((tick) => tick.value)).toContain(31);
  });

  it("keeps a name longer than the chart inside it, broken between letters", () => {
    const word = "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz";
    const layout = rows(layoutFor({ ...visual, categories: [word, "Sul"] }, NARROW));

    expect(layout.rows[0]?.lines.join("")).toBe(word);
    expect(layout.rows[0]?.lines.every((line) => getLabelWidth(line) <= NARROW)).toBe(true);
  });

  it.each([{ values: [180, 420, 640, 300, 220], width: NARROW }])(
    "keeps tick labels under sideways bars apart where they're drawn ($width px)",
    ({ values, width }) => {
      const layout = rows(
        getLayout({
          formatTick: (tick) => `${tick} km/h`,
          formatValue: String,
          visual: { ...visual, categories: REGIONS, series: [{ name: "A", values }] },
          width,
        }),
      );

      const bounds = layout.xTicks.map(({ center, label }) => {
        const half = getLabelWidth(label) / 2;
        return { left: center - half, right: center + half };
      });

      expect(bounds.length).toBeGreaterThan(1);

      expect(
        bounds.every(
          (bound, index) => index === 0 || bound.left >= (bounds[index - 1]?.right ?? 0),
        ),
      ).toBe(true);
    },
  );

  it("names every bar in full and keeps values inside the chart, whatever the names and width", async () => {
    const name = stringMatching(/^[A-Za-zÀ-ú]{1,12}(?:[ -][A-Za-zÀ-ú]{1,12}){0,3}$/u);

    await assert(
      property(
        uniqueArray(name, { maxLength: 12, minLength: 2 }),
        integer({ max: 900, min: 200 }),
        integer({ max: 3, min: 1 }),
        (categories, width, seriesCount) => {
          const series = Array.from({ length: seriesCount }, (_, seriesIndex) => ({
            name: `S${seriesIndex}`,
            values: categories.map((_category, index) => (index + seriesIndex) * 7 - 10),
          }));

          const layout = layoutFor({ ...visual, categories, series }, width);

          if (layout.orientation === "vertical") {
            return (
              layout.labels.key.length === 0 &&
              layout.labels.lines.every((lines) => lines.length === 1)
            );
          }

          const namesInFull = layout.rows.every(
            (row, index) =>
              row.lines.join("").replaceAll(" ", "") === categories[index]?.replaceAll(" ", ""),
          );

          const valuesInside =
            !layout.showValues ||
            series
              .flatMap((item) => item.values)
              .map((value) => valueLabelEdges({ layout, value }))
              .every((edge) => edge.left >= 0 && edge.right <= width);

          return namesInFull && valuesInside;
        },
      ),
    );
  });
});

describe(pointLabelOffset, () => {
  it("stays close below a valley unless the axis is in the way", () => {
    const point = { band: 50, previous: 20, width: 30, y: 100 };

    const valley = pointLabelOffset({ ...point, next: 0 });

    expect(pointLabelOffset({ ...point, next: 120 })).toBeGreaterThan(0);
    expect(valley).toBeGreaterThan(0);
    expect(valley).toBeLessThan(25);
    expect(pointLabelOffset({ ...point, next: 0, y: 175 })).toBeLessThan(-50);
  });
});
