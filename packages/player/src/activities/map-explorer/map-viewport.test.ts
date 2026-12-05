import { describe, expect, it } from "vitest";
import { isMapLabelNamed, placeMapLabels } from "./map-labels";
import { fitViewport, spreadPins } from "./map-viewport";

const map = { height: 500, width: 1000 };

describe(fitViewport, () => {
  it("zooms in on clustered places, no further than the map's detail allows", () => {
    const box = fitViewport({
      map,
      maxZoom: 4,
      points: [
        { x: 600, y: 200 },
        { x: 610, y: 205 },
      ],
    });

    expect(box.width).toBeGreaterThanOrEqual(250);
    expect(box.width).toBeLessThan(1000);
    expect(box.x).toBeLessThan(600);
    expect(box.x + box.width).toBeGreaterThan(610);
    expect(box.y).toBeLessThan(200);
    expect(box.y + box.height).toBeGreaterThan(205);
  });
});

describe(spreadPins, () => {
  const frame = { height: 300, width: 300 };

  it("separates pins in the same spot and keeps them in the frame", () => {
    const spread = spreadPins({
      distance: 40,
      frame,
      points: [
        { x: 5, y: 5 },
        { x: 5, y: 5 },
      ],
    });

    const [first, second] = spread;

    expect(first && second && Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThan(
      30,
    );

    expect(spread.every((point) => point.x >= 20 && point.y >= 20)).toBe(true);
  });
});

describe(placeMapLabels, () => {
  const named = {
    angle: 0,
    height: 12,
    kind: "street" as const,
    positions: [{ x: 160, y: 120 }],
    priority: true,
    text: "Broad Street",
    width: 80,
    x: 160,
    y: 120,
  };

  it("keeps a question name before answer-only names when the minimum cannot fit them all", () => {
    const labels = [
      { ...named, kind: "region" as const, width: 110, x: 50, y: 10 },
      { ...named, kind: "region" as const, question: true, width: 110, x: 50, y: 10 },
    ];

    const spots = placeMapLabels({ frame: { height: 20, width: 100 }, labels, pins: [] });

    expect(spots[0]).toBeNull();
    expect(spots[1]).not.toBeNull();
    expect(spots[1]!.scale).toBeGreaterThanOrEqual(0.8);
  });

  it("keeps a named street even when its only spot is under a pin", () => {
    expect(
      placeMapLabels({
        frame: { height: 240, width: 320 },
        labels: [named],
        pins: [{ x: 160, y: 120 }],
      })[0],
    ).not.toBeNull();
  });
});

describe(isMapLabelNamed, () => {
  it("matches the source or translated name in a Portuguese course", () => {
    for (const references of ["Onde fica a América do Norte?", "Onde fica North America?"]) {
      expect(
        isMapLabelNamed({ references, source: "North America", text: "América do Norte" }),
      ).toBe(true);
    }

    expect(
      isMapLabelNamed({
        references: "Onde fica a Europa?",
        source: "North America",
        text: "América do Norte",
      }),
    ).toBe(false);
  });
});
