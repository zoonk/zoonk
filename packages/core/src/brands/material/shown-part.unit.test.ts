import { describe, expect, it } from "vitest";
import { toShownPart } from "./shown-part";

const round = (area: ReturnType<typeof toShownPart>) =>
  area &&
  Object.fromEntries(Object.entries(area).map(([side, share]) => [side, Number(share.toFixed(2))]));

describe(toShownPart, () => {
  it("widens a strip to the window's own shape, and keeps what's pressed in it", () => {
    const press = { height: 0.05, width: 0.05, x: 0.8, y: 0.3 };

    expect(round(toShownPart({ height: 0.2, width: 0.5, x: 0.3, y: 0.2 }, press))).toStrictEqual({
      height: 0.55,
      width: 0.55,
      x: 0.3,
      y: 0.03,
    });
  });

  it("keeps a tall part tall, so its words stay large on a phone", () => {
    expect(round(toShownPart({ height: 0.8, width: 0.45, x: 0, y: 0.1 }, null))).toMatchObject({
      height: 0.8,
      width: 0.45,
    });

    expect(round(toShownPart({ height: 0.45, width: 0.4, x: 0, y: 0.1 }, null))).toMatchObject({
      height: 0.45,
      width: 0.45,
    });
  });

  it("never leaves the window, or cuts only its edge", () => {
    expect(round(toShownPart({ height: 0.1, width: 0.1, x: 0.95, y: 0.95 }, null))).toStrictEqual({
      height: 0.4,
      width: 0.4,
      x: 0.6,
      y: 0.6,
    });

    expect(toShownPart({ height: 0.9, width: 0.95, x: 0, y: 0.1 }, null)).toBeNull();
    expect(toShownPart(null, null)).toBeNull();
  });
});
