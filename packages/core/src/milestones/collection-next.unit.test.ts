import { describe, expect, it } from "vitest";
import { type CollectionGlasses } from "./collection-contract";
import { getNextGlasses } from "./collection-next";
import { getTrophy } from "./milestone-rules";

describe(getTrophy, () => {
  it.each([
    [0, null],
    [1, { count: 1, nextAt: 5, tier: "bronze" }],
    [4, { count: 4, nextAt: 5, tier: "bronze" }],
    [5, { count: 5, nextAt: 25, tier: "silver" }],
    [24, { count: 24, nextAt: 25, tier: "silver" }],
    [25, { count: 25, nextAt: null, tier: "gold" }],
  ])("uses the tier reached by %i wins", (count, trophy) => {
    expect(getTrophy(count)).toStrictEqual(trophy);
  });
});

describe(getNextGlasses, () => {
  it("chooses a near meter, then first use, then the best remaining meter", () => {
    const glasses: CollectionGlasses[] = [
      { current: 4, glasses: "catEye", opens: { kind: "today" }, owned: false, target: 5 },
      { current: 40, glasses: "retro", opens: { kind: "today" }, owned: false, target: 50 },
      { glasses: "diamond", opens: { kind: "buddy" }, owned: false },
      { glasses: "goggles", opens: { kind: "mockChooser" }, owned: false },
    ];

    const choose = (...keys: CollectionGlasses["glasses"][]) =>
      getNextGlasses({ actionable: new Set(keys), glasses });

    expect(choose("catEye", "retro", "diamond")).toBe("catEye");
    expect(choose("retro", "diamond")).toBe("retro");
    expect(choose("diamond")).toBe("diamond");
    expect(choose()).toBeNull();

    glasses[1] = { ...glasses[1]!, current: 39 };

    expect(choose("retro", "diamond")).toBe("diamond");
    expect(choose("retro")).toBe("retro");
  });
});
