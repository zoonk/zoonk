import { describe, expect, it } from "vitest";
import { getGround } from "./ground";

const NEUTRAL = getGround("neutral");

describe(getGround, () => {
  it.each([
    ["a green", "#1f6b52"],
    ["a navy", "#0b1f4b"],
    ["a pale blue", "#cfe4ff"],
    ["a purple", "#7c3aed"],
    ["a magenta", "#c026d3"],
    ["a lime", "#84cc16"],
  ])("washes %s in both themes", (_, company) => {
    expect(getGround({ company }).style?.backgroundColor).toMatch(/^light-dark\(color-mix/u);
  });

  it.each([
    ["our amber", "#f59e0b"],
    ["an orange", "#f97316"],
    ["a yellow", "#facc15"],
    ["a brown", "#7a4a21"],
    ["our pink-red", "#e5487b"],
    ["a red", "#dc2626"],
    ["black", "#000000"],
    ["white", "#ffffff"],
    ["a gray", "#6b7280"],
    ["no color", null],
    ["something that isn't a color", "teal"],
  ])("stays neutral for %s", (_, company) => {
    expect(getGround({ company })).toStrictEqual(NEUTRAL);
  });
});
