import { describe, expect, it } from "vitest";
import { fitViewport } from "./map-viewport";

const map = { height: 500, width: 1000 };

describe(fitViewport, () => {
  it("shows the whole map when there's nothing to frame", () => {
    expect(fitViewport({ map, maxZoom: 4, points: [] })).toStrictEqual({
      height: 500,
      width: 1000,
      x: 0,
      y: 0,
    });
  });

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

  it("keeps a shape a phone can show and stays on the map", () => {
    const box = fitViewport({
      map,
      maxZoom: 4,
      points: [
        { x: 20, y: 20 },
        { x: 980, y: 40 },
      ],
    });

    const aspect = box.height / box.width;

    expect(aspect).toBeLessThanOrEqual(1.05);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1000);
    expect(box.y + box.height).toBeLessThanOrEqual(500);
  });
});

describe("fitViewport on wide screens", () => {
  it("keeps the map short enough for the screen", () => {
    const box = fitViewport({ map, maxAspect: 0.4, maxZoom: 4, points: [{ x: 500, y: 250 }] });

    expect(box.height / box.width).toBeLessThanOrEqual(0.4);
  });
});

describe("fitViewport around regions", () => {
  it("leaves only a margin around regions when told not to spread", () => {
    const box = fitViewport({
      map,
      maxZoom: 4,
      points: [
        { x: 100, y: 100 },
        { x: 600, y: 400 },
      ],
      spread: 0.1,
    });

    expect(box.width).toBeLessThan(700);
    expect(box.x).toBeLessThan(100);
    expect(box.x + box.width).toBeGreaterThan(600);
  });
});
