import { type PlotVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { describe, expect, it } from "vitest";
import { getLabelWidth } from "./category-labels";
import { LABEL_GAP } from "./chart-layout";
import { type PlotLayout, getPlotLayout, getPlotTextScale } from "./plot-layout";
import { type PointLabel } from "./point-labels";

const PHONE = 324;
const SMALL_PHONE_CARD = 296;
const DESKTOP_CARD = 640;

const scan: PlotVisual = {
  kind: "plot",
  references: [],
  series: [
    {
      mark: "points",
      name: "Scan",
      points: [
        { label: "A", x: 0.5, y: 810 },
        { label: "B", x: 1.5, y: 880 },
        { label: "C", x: 3, y: 985 },
        { label: "D", x: 4.5, y: 890 },
        { label: "E", x: 5.5, y: 820 },
      ],
    },
  ],
  source: null,
  title: "Detector scan",
  xLabel: "Detector position",
  xUnit: "mm",
  yLabel: "Count rate",
  yUnit: "counts/s",
};

const fineScan: PlotVisual = {
  ...scan,
  references: [{ label: "Needed tonight", y: 960 }],
  series: [
    {
      mark: "lineWithPoints",
      name: "Fine scan",
      points: [
        [1.5, 880],
        [2, 930],
        [2.25, 968],
        [2.5, 992],
        [2.75, 975],
        [3, 952],
        [3.25, 925],
        [3.5, 905],
        [4, 893],
        [4.5, 890],
      ].map(([x = 0, y = 0]) => ({ label: null, x, y })),
    },
  ],
  title: "Finer scan, B to D",
};

const control: PlotVisual = {
  kind: "plot",
  references: [
    { label: "Upper limit", y: 503 },
    { label: "Target", y: 500 },
    { label: "Lower limit", y: 497 },
  ],
  series: [
    {
      mark: "lineWithPoints",
      name: "Fill weight",
      points: [499.8, 500.6, 499.3, 501, 500.4, 501.6, 502.3, 503.8, 502.9, 502.1].map(
        (y, index) => ({ label: null, x: index + 1, y }),
      ),
    },
  ],
  source: null,
  title: "Bottle fill weight, last 10 days",
  xLabel: "Day",
  xUnit: null,
  yLabel: "Fill weight",
  yUnit: "ml",
};

function layoutFor(visual: PlotVisual, width = PHONE): PlotLayout {
  return getPlotLayout({ locale: "en", visual, width });
}

function labelBox(label: PointLabel) {
  const width = getLabelWidth(label.text) - LABEL_GAP;
  const left = { end: label.x - width, middle: label.x - width / 2, start: label.x }[label.anchor];
  return { bottom: label.y + 7, left, right: left + width, top: label.y - 7 };
}

describe(getPlotLayout, () => {
  it("spaces points by their x value, so unequal intervals get unequal gaps", () => {
    const layout = layoutFor({
      ...scan,
      series: [
        {
          mark: "line",
          name: "Position",
          points: [0, 1, 10].map((x) => ({ label: null, x, y: x })),
        },
      ],
    });

    const [first, second, third] = layout.series[0] ?? [];

    expect((third?.x ?? 0) - (second?.x ?? 0)).toBeCloseTo(
      ((second?.x ?? 0) - (first?.x ?? 0)) * 9,
    );
  });

  it("keeps repeated x values as separate points", () => {
    const layout = layoutFor({
      ...scan,
      series: [
        {
          mark: "points",
          name: "Students",
          points: [
            { label: null, x: 2, y: 60 },
            { label: null, x: 2, y: 75 },
          ],
        },
      ],
    });

    expect(layout.series[0]).toHaveLength(2);
    expect(layout.series[0]?.[0]?.x).toBe(layout.series[0]?.[1]?.x);
  });

  it("keeps a name on its dot's side of a reference line, so the point never reads as past it", () => {
    const nearTarget: PlotVisual = {
      ...scan,
      references: [{ label: "Target", y: 960 }],
      series: [
        {
          mark: "points",
          name: "Scan",
          points: (scan.series[0]?.points ?? []).map((point) =>
            point.label === "C" ? { ...point, y: 952 } : point,
          ),
        },
      ],
    };

    for (const width of [SMALL_PHONE_CARD, PHONE, DESKTOP_CARD]) {
      const layout = layoutFor(nearTarget, width);
      const line = layout.references[0]?.y ?? 0;

      layout.labels.forEach((label, index) => {
        const dot = layout.series[0]?.[index];
        const box = labelBox(label);
        const below = (dot?.y ?? 0) > line;

        expect(below ? box.top >= line : box.bottom <= line).toBe(true);
      });
    }
  });

  it("moves long names into a numbered key when they would crowd, dropping none", () => {
    const names = ["North", "South", "East", "West", "Center", "Harbor", "Airport", "Hills"].map(
      (place) => `${place} warehouse`,
    );

    const crowded: PlotVisual = {
      ...scan,
      series: [
        {
          mark: "points",
          name: "Sites",
          points: [
            ...names.map((label, index) => ({ label, x: 5 + index * 0.1, y: 150 + index })),
            { label: null, x: 0, y: 100 },
            { label: null, x: 10, y: 200 },
          ],
        },
      ],
    };

    const layout = layoutFor(crowded);

    expect(layout.key.map((entry) => entry.label)).toStrictEqual(names);

    expect(layout.labels.map((label) => label.text)).toStrictEqual(
      names.map((_, index) => String(index + 1)),
    );
  });

  it("centers every x number under its value and leaves out one that would reach the corner", () => {
    const layout = layoutFor({
      ...control,
      series: [
        {
          mark: "line",
          name: "Fill weight",
          points: [1000, 1500, 2000].map((x) => ({ label: null, x, y: 500 })),
        },
      ],
    });

    for (const tick of layout.xTicks) {
      expect(tick.center).toBe(layout.x.toPixel(tick.value));
    }

    expect(layout.xTicks.map((tick) => tick.value)).toStrictEqual([1200, 1400, 1600, 1800, 2000]);
  });

  it("prints ticks that differ as different numbers", () => {
    const layout = layoutFor({
      ...scan,
      series: [
        {
          mark: "points",
          name: "Visitors",
          points: [10_000, 10_150, 10_400].map((value) => ({ label: null, x: value, y: value })),
        },
      ],
    });

    expect(new Set(layout.yTicks.map((tick) => tick.label)).size).toBe(layout.yTicks.length);
    expect(new Set(layout.xTicks.map((tick) => tick.label)).size).toBe(layout.xTicks.length);
  });

  it("continues the key's numbers from the lines to the points", () => {
    const layout = layoutFor(
      {
        ...scan,
        references: [{ label: "Temperaturgrenze", y: 900 }],
        series: [
          {
            mark: "points",
            name: "Sites",
            points: ["North", "South", "East"].map((place, index) => ({
              label: `${place} warehouse`,
              x: 5 + index * 0.05,
              y: 850 + index,
            })),
          },
        ],
      },
      200,
    );

    expect(layout.key.map((entry) => entry.marker)).toStrictEqual(["1", "2", "3", "4"]);
    expect(layout.labels.map((label) => label.text)).toStrictEqual(["2", "3", "4"]);
  });

  it("fits the y axis to the data and references, with no forced zero", () => {
    const layout = layoutFor(control);

    expect(layout.y.domain[0]).toBeGreaterThan(490);
    expect(layout.y.domain[1]).toBeGreaterThanOrEqual(503.8);
    expect(layout.y.domain[0]).toBeLessThanOrEqual(497);
  });
});

describe(getPlotTextScale, () => {
  it("never shrinks the drawing's text below the reader's size", () => {
    expect(getPlotTextScale({ boxWidth: 100, locale: "en", textScale: 1, visual: fineScan })).toBe(
      1,
    );
  });
});
