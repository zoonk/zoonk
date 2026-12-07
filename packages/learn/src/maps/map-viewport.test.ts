import { describe, expect, it } from "vitest";
import { fitViewport } from "./map-viewport";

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
