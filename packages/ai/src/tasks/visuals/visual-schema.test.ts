import { describe, expect, it } from "vitest";
import { type ChartVisual, challengeVisualSchema, lessonVisualSchema } from "./visual-schema";

const months = Array.from({ length: 14 }, (_, index) => `M${index + 1}`);

function chart(seriesCount: number): ChartVisual {
  return {
    axisStart: null,
    categories: months,
    categoryLabel: "Month",
    chart: "line",
    drawnFrom: null,
    kind: "chart",
    series: Array.from({ length: seriesCount }, (_, index) => ({
      name: `Series ${index + 1}`,
      values: months.map((_month, position) => position + index),
    })),
    source: null,
    sourceUrl: null,
    title: "Sales by month",
    unit: null,
    valueLabel: "Sales",
  };
}

describe("lesson visual schema", () => {
  it("takes a chart's categories, series and a timeline's events past the prompt's counts", () => {
    const timeline = {
      events: Array.from({ length: 11 }, (_, index) => ({
        date: String(1900 + index),
        detail: null,
        label: `Event ${index + 1}`,
      })),
      kind: "timeline",
      title: "A century",
    };

    expect(lessonVisualSchema.safeParse(chart(7)).success).toBe(true);
    expect(lessonVisualSchema.safeParse(timeline).success).toBe(true);
  });
});

const map = {
  baseMapId: "brazil-regions",
  classes: [{ label: "North", regions: [{ id: "BR-N", name: "North", value: null }], upTo: null }],
  kind: "map",
  scale: "categories",
  source: null,
  title: "Brazil's regions",
  unit: null,
};

describe("map contracts", () => {
  it("accepts maps in lesson and challenge visual contracts", () => {
    expect(lessonVisualSchema.parse(map)).toStrictEqual(map);
    expect(challengeVisualSchema.parse(map)).toStrictEqual(map);

    expect(lessonVisualSchema.safeParse({ ...map, baseMapId: "world-continents" }).success).toBe(
      false,
    );
  });
});
