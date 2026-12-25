import { lineCrossingTemplate } from "@zoonk/core/library/activities/templates/line-crossing";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import {
  type ChartDomain,
  type Point,
  chartSlides,
  crossingPoint,
  lineShiftAnswer,
  moveLine,
  movedLine,
  shiftAxis,
} from "./line-crossing-model";
import { shiftOffset } from "./line-crossing-shift";

const supply = { intercept: 1, slope: 0.5 };
const demand = { intercept: 10, slope: -1 };
const cost = { intercept: 2000, slope: 5 };
const revenue = { intercept: 0, slope: 15 };

const SMALLEST_PLOT = 192;
const HANDLE_REACH = 14 + 2.5 / 2;
const CROSSING_REACH = 7;
const HANDLES_GAP = 4;
const { breakEven } = engineModeFixtures.lineCrossing;
const supplyDemand = activityContentFixtures.lineCrossing.fields;

type Fields = ReturnType<typeof lineCrossingTemplate.fields.parse>;

const DIRECTIONS = ["left", "right", "up", "down"] as const;
const SCALES = [1e-4, 1, 1e6];
const SHIFT_SHARES = [0.001, 0.5, 0.9, 3];

const SHAPES = [
  { lines: [supply, demand], name: "supply and demand" },
  { lines: [cost, revenue], name: "break-even" },
  { lines: [{ intercept: 1000, slope: 0 }, revenue], name: "flat cost" },
  { lines: [supply, { intercept: 2, slope: 0.4999 }], name: "near-parallel" },
];

const NAMED = [
  { fields: supplyDemand, name: "supply and demand" },
  { fields: breakEven.fields, name: "break-even" },
  {
    fields: {
      ...breakEven.fields,
      lines: [
        { id: "cost", intercept: 500, label: "Cost", slope: 0 },
        { id: "revenue", intercept: 0, label: "Revenue", slope: 15 },
      ],
    },
    name: "flat cost",
  },
  {
    fields: { ...supplyDemand, shift: { amount: 2, direction: "down", line: "supply" } },
    name: "supply moved down",
  },
  {
    fields: { ...supplyDemand, shift: { amount: 2, direction: "down", line: "demand" } },
    name: "demand moved down",
  },
  {
    fields: {
      ...breakEven.fields,
      lines: [
        { id: "cost", intercept: 0.01, label: "Cost", slope: 0 },
        { id: "revenue", intercept: 0, label: "Revenue", slope: 1 },
      ],
      shift: { amount: 0.001, direction: "up", line: "cost" },
    },
    name: "a tiny cost moved up a little",
  },
  {
    fields: {
      ...breakEven.fields,
      lines: [
        { id: "cost", intercept: 1000, label: "Cost", slope: 0 },
        { id: "revenue", intercept: 0, label: "Revenue", slope: 15 },
      ],
      shift: { amount: 900, direction: "down", line: "cost" },
    },
    name: "a flat cost moved down near zero",
  },
  {
    fields: {
      ...supplyDemand,
      lines: [
        { id: "falling", intercept: 94, label: "Falling", slope: -5.7 },
        { id: "rising", intercept: 81, label: "Rising", slope: 2.6 },
      ],
      shift: { amount: 2, direction: "left", line: "rising" },
    },
    name: "steep lines crossing low",
  },
  {
    fields: {
      ...supplyDemand,
      lines: [
        { id: "rising", intercept: -23, label: "Rising", slope: 3.3 },
        { id: "falling", intercept: 72, label: "Falling", slope: -1.2 },
      ],
      shift: { amount: 36.7, direction: "left", line: "falling" },
    },
    name: "a falling line moved far left",
  },
];

const GENERATED = SHAPES.flatMap(({ lines, name }) =>
  SCALES.flatMap((scale) => {
    const scaled = lines.map((line, index) => ({
      id: `line${index + 1}`,
      intercept: line.intercept * scale,
      label: `Line ${index + 1}`,
      slope: line.slope,
    }));

    const [first, second] = scaled;
    const rest = first && second ? crossingPoint(first, second) : { x: 1, y: 1 };

    return scaled.flatMap((line) =>
      DIRECTIONS.flatMap((direction) =>
        SHIFT_SHARES.map((share) => ({
          fields: {
            ...supplyDemand,
            lines: scaled,
            shift: {
              amount: share * (shiftAxis(direction) === "horizontal" ? rest.x : rest.y),
              direction,
              line: line.id,
            },
          },
          name: `${name} at ${scale}×, ${line.id} ${direction} ${share}×`,
        })),
      ),
    );
  }),
);

const CHARTS: { fields: Fields; name: string }[] = [...NAMED, ...GENERATED]
  .filter(({ fields }) => lineCrossingTemplate.verifyFields(fields).length === 0)
  .map(({ fields, name }) => ({ fields: lineCrossingTemplate.fields.parse(fields), name }));

function onTheSmallestPlot(point: Point, { max, min }: ChartDomain): Point {
  return {
    x: ((point.x - min.x) / (max.x - min.x)) * SMALLEST_PLOT,
    y: ((point.y - min.y) / (max.y - min.y)) * SMALLEST_PLOT,
  };
}

function isOnTheSmallestPlot(point: Point, domain: ChartDomain): boolean {
  const { x, y } = onTheSmallestPlot(point, domain);
  return [x, y].every((side) => side >= HANDLE_REACH && side <= SMALLEST_PLOT - HANDLE_REACH);
}

function gapOnTheSmallestPlot(point: Point, other: Point, domain: ChartDomain): number {
  const [first, second] = [onTheSmallestPlot(point, domain), onTheSmallestPlot(other, domain)];
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function problemsIn({ fields, name }: { fields: Fields; name: string }): string[] {
  const { amount, direction } = fields.shift;
  const axis = shiftAxis(direction);
  const [first, second] = fields.lines;

  if (!first || !second) {
    return [`${name} has no two lines`];
  }

  const real = moveLine(fields.shift.line, shiftOffset(fields.shift));

  const { domain, slides } = chartSlides({ amount, axis, lines: [first, second], real });
  const crossing = crossingPoint(first, second);
  const offsetOf = (line: { id: string }) => real[line.id] ?? 0;

  const answer = crossingPoint(
    movedLine(first, offsetOf(first), axis),
    movedLine(second, offsetOf(second), axis),
  );

  const coveredAtTheAnswer = slides
    .filter(
      ({ line, slide }) =>
        gapOnTheSmallestPlot(slide.at(offsetOf(line)), answer, domain) <
        HANDLE_REACH + CROSSING_REACH,
    )
    .map(({ line }) => `${name}: the answer's crossing covers ${line.label}'s handle`);

  return [
    ...coveredAtTheAnswer,
    ...slides.flatMap(({ line, slide: { at, offsets } }, index) => {
      const realOffset = real[line.id] ?? 0;
      const where = (offset: number) => `${name}: ${line.label} at ${offset}`;
      const other = slides[1 - index];

      return [
        ...offsets
          .filter(
            (offset) =>
              other &&
              offset >= Math.min(0, realOffset) &&
              offset <= Math.max(0, realOffset) &&
              gapOnTheSmallestPlot(at(offset), other.slide.at(0), domain) <
                HANDLE_REACH * 2 + HANDLES_GAP,
          )
          .map((offset) => `${where(offset)} covers ${other?.line.label}'s handle`),
        ...offsets
          .filter((offset) => !isOnTheSmallestPlot(at(offset), domain))
          .map((offset) => `${where(offset)} leaves the chart at ${JSON.stringify(at(offset))}`),
        ...(gapOnTheSmallestPlot(at(0), crossing, domain) < HANDLE_REACH + CROSSING_REACH
          ? [`${where(0)} covers the crossing`]
          : []),
        ...(offsets.some((offset) => Math.abs(offset - realOffset) <= amount * 1e-9)
          ? []
          : [`${where(realOffset)} is out of reach`]),
      ];
    }),
  ];
}

describe(movedLine, () => {
  it("moves a line right by giving every y more x", () => {
    const moved = movedLine(supply, -2, "horizontal");

    expect(moved).toStrictEqual({ intercept: 2, slope: 0.5 });
    expect(crossingPoint(moved, demand).x).toBeCloseTo(16 / 3);
    expect(crossingPoint(moved, demand).y).toBeCloseTo(14 / 3);
  });
});

describe(lineShiftAnswer, () => {
  it("names the moved line and its direction along the shift's axis", () => {
    expect(lineShiftAnswer(moveLine("supply", -1), "horizontal")).toStrictEqual({
      curve: "supply",
      direction: "left",
      kind: "curveShift",
    });

    expect(lineShiftAnswer(moveLine("cost", 100), "vertical")).toStrictEqual({
      curve: "cost",
      direction: "up",
      kind: "curveShift",
    });
  });

  it("has no answer before anything moves", () => {
    expect(lineShiftAnswer({}, "horizontal")).toBeNull();
    expect(lineShiftAnswer({ demand: 0, supply: 0 }, "horizontal")).toBeNull();
  });
});

describe(chartSlides, () => {
  it("keeps every handle on the chart, off the other handle on the way to the answer, off the crossing at rest and at the answer, and the right move in reach", () => {
    expect(CHARTS.length).toBeGreaterThan(NAMED.length);
    expect(CHARTS.flatMap((chart) => problemsIn(chart))).toStrictEqual([]);
  });
});
