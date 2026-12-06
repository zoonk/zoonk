import { describe, expect, it } from "vitest";
import { mapClassTones, mapCrop, mapEntries, sortedRegions } from "./map-classes";

function ranges(count: number) {
  return {
    classes: Array.from({ length: count }, () => ({ label: "", regions: [], upTo: null })),
    scale: "ranges" as const,
  };
}

describe(mapClassTones, () => {
  it.each([
    [2, ["fill-viz-step-2", "fill-viz-step-4"]],
    [3, ["fill-viz-step-1", "fill-viz-step-3", "fill-viz-step-5"]],
    [4, ["fill-viz-step-1", "fill-viz-step-2", "fill-viz-step-4", "fill-viz-step-5"]],
    [
      5,
      [
        "fill-viz-step-1",
        "fill-viz-step-2",
        "fill-viz-step-3",
        "fill-viz-step-4",
        "fill-viz-step-5",
      ],
    ],
  ])("spreads %i ranges over the ramp, lowest first", (count, fills) => {
    expect(mapClassTones(ranges(count)).map((tone) => tone.fill)).toStrictEqual(fills);
  });

  it("gives categories the chart's series colors in order", () => {
    expect(
      mapClassTones({ ...ranges(6), scale: "categories" }).map((tone) => tone.fill),
    ).toStrictEqual([
      "fill-viz-accent",
      "fill-viz-secondary",
      "fill-viz-highlight",
      "fill-viz-series-4",
      "fill-viz-series-5",
      "fill-viz-series-6",
    ]);
  });
});

describe(mapEntries, () => {
  it("finds each region's class", () => {
    const entries = mapEntries({
      classes: [
        { label: "Até 5%", regions: [{ id: "BR-SP", name: "São Paulo", value: 2.9 }], upTo: 5 },
        { label: "Mais de 5%", regions: [{ id: "BR-BA", name: "Bahia", value: 12.6 }], upTo: null },
      ],
    });

    expect(entries.get("BR-BA")).toMatchObject({ classIndex: 1, name: "Bahia", value: 12.6 });
    expect(entries.size).toBe(2);
  });
});

describe(sortedRegions, () => {
  it("orders names as the content's language does", () => {
    const regions = [
      { classIndex: 0, id: "b", name: "Ácre", value: null },
      { classIndex: 0, id: "a", name: "Bahia", value: null },
      { classIndex: 0, id: "c", name: "Amapá", value: null },
    ];

    expect(sortedRegions(regions, "pt").map((region) => region.name)).toStrictEqual([
      "Ácre",
      "Amapá",
      "Bahia",
    ]);
  });
});

describe(mapCrop, () => {
  const drawing = {
    height: 500,
    maxZoom: 4,
    regions: [
      { box: { height: 50, width: 50, x: 600, y: 200 }, id: "listed" },
      { box: { height: 400, width: 400, x: 0, y: 0 }, id: "unlisted" },
    ],
    width: 1000,
  };

  const visual = {
    classes: [{ label: "A", regions: [{ id: "listed", name: "A", value: null }], upTo: null }],
  };

  it("frames the listed regions, no closer than the drawing's detail allows", () => {
    const crop = mapCrop({ drawing, visual });

    expect(crop.width).toBeGreaterThanOrEqual(250);
    expect(crop.x).toBeLessThanOrEqual(600);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(650);
    expect(crop.y).toBeLessThanOrEqual(200);
    expect(crop.y + crop.height).toBeGreaterThanOrEqual(250);
  });

  it("keeps a wide map wide", () => {
    const crop = mapCrop({
      drawing: {
        ...drawing,
        regions: [{ box: { height: 100, width: 900, x: 50, y: 200 }, id: "listed" }],
      },
      visual,
    });

    expect(crop.height / crop.width).toBeLessThan(0.5);
  });
});
